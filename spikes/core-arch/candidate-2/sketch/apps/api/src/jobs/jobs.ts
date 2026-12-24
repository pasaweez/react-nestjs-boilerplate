/**
 * BullMQ as a plain table, no `@nestjs/bullmq` (its @Processor discovery scans providers).
 * One `JobDef` per consumer or timed tick. `JobRunner` starts workers in `onApplicationBootstrap`
 * only, so spec generation (no init) opens no Redis connection.
 */
import type { ModuleRef } from '@nestjs/core';
import type { Job } from 'bullmq';
import type { Redis } from 'ioredis';

export type JobDef =
  | {
      readonly kind: 'consumer';
      /** Queue name; must have no `:`. */
      readonly queue: string;
      readonly concurrency: number;
      /** Pure-ish handler; gets dependencies through `deps.get(Token)`. Parse `job.data` with zod first. */
      readonly handle: (job: Job, deps: Pick<ModuleRef, 'get'>) => Promise<void>;
    }
  | {
      readonly kind: 'tick';
      /**
       * Scheduler id AND job name in the shared `api-schedules` queue (QUEUES.apiSchedules).
       * One queue for all ticks, so a tick whose JobDef was deleted (examples:remove) is found
       * and its scheduler removed by the dispatcher below (self-healing leftover in Redis).
       */
      readonly id: string;
      readonly everyMs: number;
      readonly handle: (deps: Pick<ModuleRef, 'get'>) => Promise<void>;
    };

/**
 * Started by JobsModule. Idempotent; safe to call on every ioredis 'ready' (SPEC K6 "Container restart":
 * Redis without persistence loses schedulers; re-upserting on reconnect restores them).
 *
 *   reconcile():   (boot and every ioredis 'ready')
 *     for tick in ticks: await schedules.upsertJobScheduler(tick.id, { every: tick.everyMs }, { name: tick.id })
 *   removeStale(): (boot only) for s of await schedules.getJobSchedulers(): if !ticksById.has(s.key) removeJobScheduler(s.key)
 *     A removed example's scheduler is deleted when the new build boots. Not in the dispatcher: during a
 *     rolling deploy an old instance would delete a new version's scheduler.
 *   tick dispatcher (Worker on api-schedules, concurrency = ticks.length, so a slow example tick cannot stall the relay):
 *     def = ticksById.get(job.name); if (!def) return   // unknown tick: ignore
 *     await def.handle(deps)
 *   consumers: new Worker(def.queue, (job) => def.handle(job, deps), { connection, concurrency })
 */
export class JobRunner {
  constructor(
    private readonly defs: readonly JobDef[],
    private readonly connection: Redis,
    private readonly deps: Pick<ModuleRef, 'get'>,
    private readonly schedulesQueue: string,
  ) {}
  async start(): Promise<void> {
    throw new Error('not implemented');
  }
  /**
   * Queues for producers (`fan-out-event`, `live-push`, example queues), created on first use.
   * Nothing is constructed before `start()`, so spec generation (no init) opens no Redis connection
   * whether or not BullMQ's Queue connects in its constructor (not checked).
   */
  queue(_name: string): import('bullmq').Queue {
    throw new Error('not implemented');
  }
  async reconcile(): Promise<void> {
    throw new Error('not implemented');
  }
  async stop(): Promise<void> {
    throw new Error('not implemented');
  }
}
