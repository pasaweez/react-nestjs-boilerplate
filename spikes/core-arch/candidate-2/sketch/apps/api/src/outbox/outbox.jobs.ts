/**
 * Core api jobs. Listed in `coreJobs` (src/app.ts). The relay is a tick that DRAINS:
 * one claim per 1 s tick would cap the path at 1 event/s.
 */
import { QUEUES, type FanOutEventJob } from '@repo/schemas';
import { JobRunner, type JobDef } from '../jobs/jobs.js';
import { OUTBOX_STORE, type ClaimedRow, type OutboxRepository } from './outbox.prisma-repository.js';

export const RELAY_LEASE_MS = 5_000;
export const RELAY_MAX_PER_TICK = 500;
export const OUTBOX_RETENTION_MS = 7 * 24 * 3600_000;

export type RelayStep =
  | { kind: 'hand_off'; job: FanOutEventJob }
  | { kind: 'invalid'; detail: string }
  | { kind: 'skip_unknown_type'; type: string };

/** Pure: claimed row -> what to do. `unknown_type` after examples:remove is marked handed_off with no job. */
export function relayStep(_row: ClaimedRow): RelayStep {
  // parsed.ok          -> hand_off { eventId, type, eventKey, ownerId, occurredAt: createdAt ISO, data }
  // reason bad_data    -> invalid (producer bug; e.g. trigger json_object drifted from the catalog)
  // reason unknown_type-> skip_unknown_type
  throw new Error('not implemented');
}

export const relayOutboxEvents: JobDef = {
  kind: 'tick',
  id: 'relay-outbox-events',
  everyMs: 1_000,
  handle: async (deps) => {
    const store = deps.get<OutboxRepository>(OUTBOX_STORE);
    const queue = deps.get(JobRunner).queue(QUEUES.fanOutEvent);
    // for (let i = 0; i < RELAY_MAX_PER_TICK; i++) {
    //   const now = new Date(); const row = await store.claimOne(now, new Date(+now + RELAY_LEASE_MS)); if (!row) break
    //   const step = relayStep(row)
    //   if (step.kind === 'hand_off') await queue.add(QUEUES.fanOutEvent, step.job, { jobId: step.job.eventId, removeOnComplete: { age: 86_400 } })
    //   if (step.kind === 'invalid') { await store.markInvalid(row, step.detail); continue }
    //   await store.markHandedOff(row, new Date())   // crash before this line: row re-claimed after lease, same jobId (P2 Q2c)
    // }
    // await store.purgeHandedOff(new Date(Date.now() - OUTBOX_RETENTION_MS), 1000)
    void store;
    void queue;
    throw new Error('not implemented');
  },
};
