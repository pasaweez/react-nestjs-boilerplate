import {
  eventCatalog,
  fanOutEventJobSchema,
  type EventCatalogShape,
} from '@repo/schemas';
import { randomUUID } from 'node:crypto';
import type { DeliveriesRepository } from './deliveries.repository.ts';

/**
 * One delivery per subscribed endpoint, one insert at a time with no transaction (SPEC 7.4 step 4).
 * A repeat skips the rows that exist and writes the rest. An unknown type or bad data throws: the
 * outbox row is already handed off, so only the job retry and the failed set keep the event (api
 * can ship a type before the worker has it).
 */
export async function fanOut(
  raw: unknown,
  deliveries: DeliveriesRepository,
  catalog: EventCatalogShape = eventCatalog,
) {
  const job = fanOutEventJobSchema.parse(raw);
  const def = Object.hasOwn(catalog, job.type) ? catalog[job.type] : undefined;
  if (!def) throw new Error(`unknown event type: ${job.type}`);
  const data = def.data.parse(job.data);
  const payload = {
    type: job.type,
    timestamp: job.occurredAt,
    data,
  };
  let inserted = 0;
  for (const endpointId of await deliveries.subscribedEndpointIds(
    job.ownerId,
    job.type,
  )) {
    const created = await deliveries.insert({
      webhookId: `msg_${randomUUID()}`,
      eventId: job.eventId,
      eventType: job.type,
      eventKey: job.eventKey,
      endpointId,
      ownerId: job.ownerId,
      payload,
    });
    if (created) inserted++;
  }
  return { inserted };
}
