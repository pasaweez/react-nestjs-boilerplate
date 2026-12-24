import { FAN_OUT_QUEUE, type EventCatalogShape } from '@repo/schemas';
import { Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { DeliveriesRepository } from '../../deliveries/deliveries.repository.ts';
import { fanOut } from '../../deliveries/fan-out.ts';

export function startFanOut(
  connection: Redis,
  deliveries: DeliveriesRepository,
  catalog?: EventCatalogShape,
) {
  const worker = new Worker(
    FAN_OUT_QUEUE,
    (job) => fanOut(job.data, deliveries, catalog),
    { connection, concurrency: 8 },
  );
  worker.on('error', (error) => console.error(`fan-out: ${error.message}`));
  worker.on('failed', (job, error) => {
    // "failed for good" is the line to alert on: no retry is left.
    const last = job && job.attemptsMade >= (job.opts.attempts ?? 1);
    console.error(
      `fan-out: job ${job?.name} ${job?.id} ${last ? 'failed for good' : 'failed'}: ${error.message}`,
    );
  });
  return worker;
}
