import type { z } from 'zod';

/** `app`: written to the api outbox through `raise()`. `events`: written straight into events. */
export type RaisedBy = 'app' | 'events';

interface EventDefBase<S extends z.ZodType> {
  /** The `data` part of the webhook payload. */
  readonly data: S;
  readonly summary: string;
  /** Idempotency key suffix. Full key = `<type>:<key(data)>`. */
  key(data: z.output<S>): string;
}

/** An `app` event must name its owner user; an `events` event has none. */
export type EventDef<S extends z.ZodType = z.ZodType> = EventDefBase<S> &
  (
    | { readonly raisedBy: 'app'; subject(data: z.output<S>): string }
    | { readonly raisedBy: 'events'; readonly subject?: never }
  );

/** Keeps literal types. The way to write a catalog entry. */
export const defineEvent = <const R extends RaisedBy, S extends z.ZodType>(
  def: EventDefBase<S> & { readonly raisedBy: R } & (R extends 'app'
      ? { subject(data: z.output<S>): string }
      : { readonly subject?: never }),
) => def;

export type EventCatalogShape = Readonly<Record<string, EventDef>>;
