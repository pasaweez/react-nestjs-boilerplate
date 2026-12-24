import type {
  BeforeApplicationShutdown,
  INestApplicationContext,
} from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';

/** One queue for every timed job (SPEC 7.3). */
export const SCHEDULE_QUEUE = 'api-schedules';
const CLOSE_TIMEOUT_MS = 10_000;

export interface JobContext {
  get: INestApplicationContext['get'];
  /** A producer queue, made on first use and closed with the runner. */
  queue: (name: string) => Queue;
}

export interface JobDef {
  /** Also the scheduler id in Redis. */
  readonly name: string;
  /** Milliseconds. */
  readonly every: number;
  run(context: JobContext): Promise<unknown>;
}

export class Jobs implements BeforeApplicationShutdown {
  private readonly logger = new Logger('Jobs');
  private stop?: () => Promise<void>;

  /**
   * Call after `listen()`. Returns at once, also with Redis down. The promise resolves when the
   * schedulers are in Redis.
   */
  start(
    app: Pick<INestApplicationContext, 'get'>,
    redisUrl: string,
    jobs: readonly JobDef[],
  ): Promise<void> {
    const log = (error: Error) => this.logger.error(error.message);
    const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
    connection.on('error', log);
    const queues = new Map<string, Queue>();
    const queue = (name: string) => {
      let found = queues.get(name);
      if (!found) {
        found = new Queue(name, { connection });
        found.on('error', log);
        queues.set(name, found);
      }
      return found;
    };
    const context: JobContext = { get: app.get.bind(app), queue };
    const schedules = queue(SCHEDULE_QUEUE);
    const byName = new Map(jobs.map((job) => [job.name, job]));
    const worker = new Worker(
      SCHEDULE_QUEUE,
      async ({ name }) => {
        await byName.get(name)?.run(context);
      },
      // A slow job must not delay the others.
      { connection, concurrency: Math.max(1, jobs.length) },
    );
    worker.on('error', log);
    worker.on('failed', (job, error) => {
      // "failed for good" is the line to alert on: no retry is left.
      const last = job && job.attemptsMade >= (job.opts.attempts ?? 1);
      this.logger.error(
        `job ${job?.name} ${job?.id} ${last ? 'failed for good' : 'failed'}: ${error.message}`,
      );
    });

    let synced!: () => void;
    const ready = new Promise<void>((resolve) => (synced = resolve));
    const sync = async () => {
      for (const { name, every } of jobs)
        await schedules.upsertJobScheduler(
          name,
          { every },
          { name, opts: { removeOnComplete: true, removeOnFail: 100 } },
        );
      // A removed example must not leave a live scheduler behind.
      for (const { key } of await schedules.getJobSchedulers())
        if (!byName.has(key)) await schedules.removeJobScheduler(key);
      synced();
    };
    // On every connect: a restarted Redis without persistence has lost the schedulers.
    connection.on('ready', () => void sync().catch(log));

    this.stop = async () => {
      // With Redis down a graceful close never returns (spikes/core-p5), so force it.
      const up = connection.status === 'ready';
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, up ? CLOSE_TIMEOUT_MS : 0);
      });
      await Promise.race([worker.close(!up).catch(log), timeout]);
      clearTimeout(timer);
      await Promise.all([...queues.values()].map((q) => q.close().catch(log)));
      connection.disconnect();
    };
    return ready;
  }

  async beforeApplicationShutdown() {
    await this.stop?.();
  }
}
