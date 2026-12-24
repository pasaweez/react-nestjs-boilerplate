import { FAN_OUT_QUEUE, type FanOutEventJob } from '@repo/schemas';
import type { Queue } from 'bullmq';
import type { JobDef } from '../jobs/jobs.ts';
import {
  OUTBOX_REPOSITORY,
  type OutboxRepository,
} from './outbox.repository.ts';

export const LEASE_MS = 5_000;
const BATCH = 500;
const KEEP_MS = 7 * 86_400_000;

/**
 * Hands pending rows to events. One row is claimed at a time, so a lease never runs out while a
 * row waits in a batch. A crash between `add` and the mark adds the same job id again.
 */
export async function relayOutboxEvents(
  outbox: OutboxRepository,
  queue: Pick<Queue, 'add'>,
  now = () => new Date(),
) {
  for (let i = 0; i < BATCH; i++) {
    const row = await outbox.claimOne(now(), LEASE_MS);
    if (!row) break;
    const job: FanOutEventJob = {
      eventId: row.eventId,
      type: row.eventType,
      eventKey: row.eventKey,
      ownerId: row.ownerId,
      data: JSON.parse(row.payload),
      occurredAt: new Date(row.createdAt).toISOString(),
    };
    await queue.add(FAN_OUT_QUEUE, job, {
      jobId: row.eventId,
      // The row is marked next, so the job must survive a long events or MongoDB outage.
      attempts: 20,
      backoff: { type: 'exponential', delay: 1_000 },
      removeOnComplete: { age: 86_400 },
      removeOnFail: { count: 10_000 },
    });
    await outbox.markHandedOff(row.id, now());
  }
  await outbox.deleteHandedOffBefore(new Date(now().getTime() - KEEP_MS));
}

export const relayOutboxJob: JobDef = {
  name: 'relay-outbox-events',
  every: 1_000,
  run: ({ get, queue }) =>
    relayOutboxEvents(
      get<OutboxRepository>(OUTBOX_REPOSITORY),
      queue(FAN_OUT_QUEUE),
    ),
};
