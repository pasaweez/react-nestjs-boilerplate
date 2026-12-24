import { z } from 'zod';
import { examples } from '../examples.js';
import { coreEvents } from './core.js';
import type { EventDef } from './define.js';

/**
 * THE event catalog. One object, merged once. Every list of event types in the repo is derived
 * from it: outbox typing (api), subscription enum (api + events), fan-out routing (events),
 * payload parsing (relay, fan-out, sender), OpenAPI `webhooks` (spec script), K7 spec shrink.
 */
export const eventCatalog = { ...coreEvents, ...examples.events } as const;
type Catalog = typeof eventCatalog;

export type EventType = keyof Catalog & string;
export type EventData<T extends EventType> = z.output<Catalog[T]['data']>;

type TypesWhere<P extends keyof EventDef, V> = {
  [K in EventType]: Catalog[K][P] extends V ? K : never;
}[EventType];

/** Types app code may raise through the outbox. `user.created` and `webhook.test` are excluded. */
export type AppEventType = TypesWhere<'raisedBy', 'app'>;
/** Types that land in the api outbox (app + trigger). */
export type OutboxEventType = TypesWhere<'raisedBy', 'app' | 'trigger'>;
/** Types a user may put on their own endpoint. */
export type OwnerEventType = TypesWhere<'audience', 'owner'>;

/** One event that app code wants to append. Built with `raise()`; written with `appendEvents(tx, ...)`. */
export type EventDraft = { [K in AppEventType]: { readonly type: K; readonly data: EventData<K> } }[AppEventType];

/** Typed constructor. `raise('user.created', ...)` does not compile. */
export const raise = <T extends AppEventType>(type: T, data: EventData<T>) => ({ type, data }) as EventDraft;

/** A parsed event of any type, as the relay, fan-out and sender see it. */
export type CatalogEvent = { [K in EventType]: { readonly type: K; readonly data: EventData<K> } }[EventType];

/** Standard Webhooks payload (the bytes a receiver gets). Built in one place. */
export type WebhookPayload = { [K in EventType]: { type: K; timestamp: string; data: EventData<K> } }[EventType];

export const isEventType = (s: string): s is EventType => Object.hasOwn(eventCatalog, s);

/** Full idempotency key, `<type>:<key(data)>`. */
export const eventKeyOf = (e: CatalogEvent): string => {
  const def = eventCatalog[e.type] as EventDef;
  return `${e.type}:${def.key(e.data)}`;
};

export type ParseResult =
  | { ok: true; event: CatalogEvent }
  | { ok: false; reason: 'unknown_type' | 'bad_data'; detail: string };

/**
 * Boundary parse for data read from SQLite, BullMQ or Mongo.
 * `unknown_type` is a legal state after `examples:remove` (old rows, old endpoint subscriptions);
 * callers skip it. `bad_data` means a producer bug (for example the trigger SQL drifted).
 */
export function parseEvent(type: string, data: unknown): ParseResult {
  if (!isEventType(type)) return { ok: false, reason: 'unknown_type', detail: type };
  const r = (eventCatalog[type] as EventDef).data.safeParse(data);
  if (!r.success) return { ok: false, reason: 'bad_data', detail: r.error.message };
  return { ok: true, event: { type, data: r.data } as CatalogEvent };
}

export const toWebhookPayload = (e: CatalogEvent, occurredAt: Date): WebhookPayload =>
  ({ type: e.type, timestamp: occurredAt.toISOString(), data: e.data }) as WebhookPayload;

/** An event that lands in the api outbox. `EventDraft` (app events) is assignable to it. */
export type OutboxCatalogEvent = Extract<CatalogEvent, { type: OutboxEventType }>;

/** Subject user of an outbox event (fills `OutboxEvent.ownerId`). */
export const subjectOf = (e: OutboxCatalogEvent): string =>
  (eventCatalog[e.type] as { subject: (d: unknown) => string }).subject(e.data);

export const audienceOf = (t: EventType) => eventCatalog[t].audience;

/** Runtime list for the subscription enum. Derived, never typed by hand. */
export const ownerEventTypes = (Object.keys(eventCatalog) as EventType[]).filter(
  (t): t is OwnerEventType => eventCatalog[t].audience === 'owner',
);

/** Request body field for creating or updating an endpoint. */
export const subscribableEventTypes = z
  .array(z.enum(ownerEventTypes as [OwnerEventType, ...OwnerEventType[]]))
  .min(1)
  .max(20);
