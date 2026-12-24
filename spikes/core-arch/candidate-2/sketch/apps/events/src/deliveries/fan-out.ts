/**
 * SPEC 7.4 step 4 with one change: recipients depend on the event's catalog `audience`.
 *   owner    -> active endpoints with scope 'owner', ownerId = event.ownerId, subscribed to the type
 *   operator -> the operator endpoint (scope 'operator') if active and subscribed to the type
 * `user.created` is operator: a just-signed-up user has no endpoints, and other users must not see sign-ups.
 */
import { audienceOf, fanOutEventJob, parseEvent, toWebhookPayload, type CatalogEvent, type EventType } from '@repo/schemas';
import { randomUUID } from 'node:crypto';

/** Mongo filter as plain data, built by a pure function. The repository turns it into Prisma `where`. */
export type EndpointFilter =
  | { readonly scope: 'owner'; readonly ownerId: string; readonly eventType: EventType }
  | { readonly scope: 'operator'; readonly eventType: EventType };

export function recipientsFilter(type: EventType, ownerId: string): EndpointFilter {
  return audienceOf(type) === 'operator' ? { scope: 'operator', eventType: type } : { scope: 'owner', ownerId, eventType: type };
}

export interface NewDelivery {
  readonly webhookId: string;
  readonly eventId: string;
  readonly eventType: EventType;
  readonly eventKey: string;
  readonly endpointId: string;
  readonly ownerId: string | null;
  readonly payload: ReturnType<typeof toWebhookPayload>;
}

export type FanOutPlan =
  | { kind: 'deliver'; filter: EndpointFilter; build: (endpointIds: readonly string[]) => NewDelivery[] }
  | { kind: 'skip'; reason: 'unknown_type' | 'bad_data'; detail: string };

/** Pure: job data -> plan. Unknown type (example removed while jobs were queued) is skipped, not failed. */
export function planFanOut(raw: unknown): FanOutPlan {
  const job = fanOutEventJob.parse(raw);
  const parsed = parseEvent(job.type, job.data);
  if (!parsed.ok) return { kind: 'skip', reason: parsed.reason, detail: parsed.detail };
  const event: CatalogEvent = parsed.event;
  const payload = toWebhookPayload(event, new Date(job.occurredAt));
  return {
    kind: 'deliver',
    filter: recipientsFilter(event.type, job.ownerId),
    build: (ids) =>
      ids.map((endpointId) => ({
        webhookId: `msg_${randomUUID()}`,
        eventId: job.eventId,
        eventType: event.type,
        eventKey: job.eventKey,
        endpointId,
        ownerId: job.ownerId,
        payload,
      })),
  };
}

/**
 * Store (deliveries.prisma-repository.ts):
 *   insertIgnoringDuplicates(rows): one `create` per row, NO transaction; catch P2002 on
 *   (eventKey, endpointId) and count it as a duplicate. A duplicate-key error inside a Mongo
 *   transaction aborts the whole transaction, so per-row skip inside one tx does not work.
 *   A crash halfway leaves some rows; the BullMQ retry re-runs the job, the unique key skips the
 *   rows that exist, the rest are inserted: same end state. This differs from SPEC 7.4 step 4
 *   ("in one Prisma 6 $transaction"); listed as an owner question.
 */
export interface DeliveriesStore {
  activeEndpointIds(filter: EndpointFilter): Promise<string[]>;
  insertIgnoringDuplicates(rows: readonly NewDelivery[]): Promise<{ inserted: number; duplicates: number }>;
}
