// apps/api/src/outbox/relay.processor.ts  (queue 'relay-outbox-events', scheduler id fixed, every 1 s)
import type { Queue } from 'bullmq';
import type { FanOutJob } from '@repo/schemas';
import type { OutboxRepository } from './outbox.service';

export class OutboxRelayProcessor {
  constructor(private readonly repo: OutboxRepository, private readonly fanOut: Queue<FanOutJob>) {}

  /** upsertJobScheduler on boot and again on every Redis 'ready' (idempotent). */
  onApplicationBootstrap(): Promise<void> {
    throw new Error('not implemented');
  }

  async process(): Promise<void> {
    // repeat at most 100 times:
    //   row = repo.claim(new Date(), 5_000); if (!row) break
    //   fanOut.add('fan-out-event', { eventId, eventKey, ownerId,
    //       body: { type: row.eventType, timestamp: row.createdAt.toISOString(), data: JSON.parse(row.payload) } },
    //     { jobId: row.eventId, attempts: 10, backoff: exponential, removeOnComplete: { age: 86_400 } })
    //   repo.markHandedOff(row.id)
    // then repo.deleteHandedOffBefore(now - 7 d)
    // crash between add and mark: row stays pending, re-added after lease; events' unique key is the guard.
    throw new Error('not implemented');
  }
}
