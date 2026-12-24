import { ConnectionOptions, Queue, Worker } from 'bullmq';
import { SCHEDULE_QUEUE } from '../shared/redis.js';
import type { JobDef } from './job-def.js';

export async function startJobs(jobs: JobDef[], connection: ConnectionOptions) {
  const names = new Set([SCHEDULE_QUEUE, ...jobs.map((j) => j.queue)]);
  const queues = new Map([...names].map((n) => [n, new Queue(n, { connection })]));

  for (const j of jobs) {
    if (j.every) await queues.get(j.queue)!.upsertJobScheduler(j.name, { every: j.every }, { name: j.name });
  }

  const scheduled = queues.get(SCHEDULE_QUEUE)!;
  const defined = new Set(jobs.filter((j) => j.queue === SCHEDULE_QUEUE && j.every).map((j) => j.name));
  for (const s of await scheduled.getJobSchedulers()) {
    if (!defined.has(s.key)) await scheduled.removeJobScheduler(s.key);
  }

  const workers = [...names].map(
    (n) =>
      new Worker(
        n,
        async (job) => {
          const def = jobs.find((j) => j.queue === n && j.name === job.name);
          if (!def) throw new Error(`no handler for ${n}/${job.name}`);
          await def.handle(job);
        },
        { connection },
      ),
  );

  return async () => {
    await Promise.all(workers.map((w) => w.close()));
    await Promise.all([...queues.values()].map((q) => q.close()));
  };
}
