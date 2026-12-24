import { z } from 'zod';

/**
 * Who may receive an event.
 * - `owner`: endpoints the event's owner registered (`/settings/webhooks`). Users may subscribe.
 * - `operator`: the one operator endpoint configured in events env. Users may NOT subscribe.
 *   Prior art: Stripe splits endpoints into "Your account" and "Connected accounts" scopes.
 */
export type Audience = 'owner' | 'operator';

/**
 * Who writes the outbox row (or the delivery, for `events`).
 * - `app`: api code through `raise()` + `appendEvents(tx, ...)`.
 * - `trigger`: a SQLite trigger in a migration. App code cannot raise it (compile error).
 * - `events`: written straight into events (only `webhook.test`). Never in the api outbox.
 */
export type RaisedBy = 'app' | 'trigger' | 'events';

interface EventDefBase<A extends Audience, R extends RaisedBy, S extends z.ZodType> {
  readonly audience: A;
  readonly raisedBy: R;
  /** The `data` part of the Standard Webhooks payload. The envelope is added by `toWebhookPayload`. */
  readonly data: S;
  /** One line for OpenAPI `webhooks.<type>.post.summary`. */
  readonly summary: string;
  /**
   * Idempotency key suffix, derived from the data. Full key = `<type>:<key(data)>`.
   * Unique in api `OutboxEvent.eventKey` and, with endpointId, in events `Delivery`.
   */
  key(data: z.output<S>): string;
}

/**
 * Events that land in the api outbox (`app`, `trigger`) must name their subject user, which fills
 * `OutboxEvent.ownerId` and selects the owner's endpoints. Required by the type, so a new event cannot forget it.
 */
export type EventDef<
  A extends Audience = Audience,
  R extends RaisedBy = RaisedBy,
  S extends z.ZodType = z.ZodType,
> = EventDefBase<A, R, S> & (R extends 'events' ? { readonly subject?: never } : { subject(data: z.output<S>): string });

/** Identity function that keeps literal types. The only way to write a catalog entry. */
export const defineEvent = <const A extends Audience, const R extends RaisedBy, S extends z.ZodType>(
  def: EventDef<A, R, S>,
): EventDef<A, R, S> => def;

export type EventCatalogShape = Readonly<Record<string, EventDef>>;
