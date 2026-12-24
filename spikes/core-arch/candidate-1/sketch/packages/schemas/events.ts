// packages/schemas/src/events/{define,core}.ts  (zod only, no Nest, no Node imports)
import { z } from 'zod';

/** who may subscribe: 'user' = the owner of the event; 'system' = operator-created endpoints only */
export type Audience = 'user' | 'system';
/** how it enters the pipeline. Only 'app' definitions are accepted by OutboxService.raise. */
export type Source = 'app' | 'trigger' | 'test';

export const SYSTEM_OWNER = 'system';

export interface EventDef<
  N extends string = string,
  S extends z.ZodObject = z.ZodObject,
  Src extends Source = Source,
> {
  readonly type: N;
  readonly data: S;
  readonly source: Src;
  readonly audience: Audience;
  readonly description: string;
}

export const defineEvent = <const N extends string, S extends z.ZodObject, const Src extends Source>(
  def: EventDef<N, S, Src>,
): EventDef<N, S, Src> => def;

/** The wire body of every delivery: { type, timestamp, data }. Built in one place, used for docs and sends. */
export const envelope = <D extends EventDef>(def: D) =>
  z.strictObject({ type: z.literal(def.type), timestamp: z.iso.datetime(), data: def.data });

// --- core definitions (packages/schemas/src/events/core.ts) ---
export const webhookTest = defineEvent({
  type: 'webhook.test',
  source: 'test',
  audience: 'user',
  description: 'Sent on demand to one endpoint.',
  data: z.strictObject({ endpointId: z.string(), message: z.string().min(1) }),
});

export const userCreated = defineEvent({
  type: 'user.created',
  source: 'trigger',
  audience: 'system',
  description: 'A user signed up. Raised by a database trigger.',
  data: z.strictObject({ id: z.string(), email: z.email() }),
});

/** names an endpoint may subscribe to; sent by api to events as opaque strings */
export const subscribable = (defs: readonly EventDef[], audience: Audience): string[] =>
  defs.filter((d) => d.source !== 'test' && d.audience === audience).map((d) => d.type);

// --- job payload shared by api relay and events worker (packages/schemas/src/jobs/fan-out-event.ts) ---
export const fanOutJob = z.object({
  eventId: z.uuid(),
  eventKey: z.string(),
  ownerId: z.string(),
  body: z.object({ type: z.string(), timestamp: z.iso.datetime(), data: z.record(z.string(), z.unknown()) }),
});
export type FanOutJob = z.infer<typeof fanOutJob>;

// --- live (Socket.IO) events: same pattern, drives AsyncAPI ---
export interface LiveEventDef<N extends string = string, S extends z.ZodObject = z.ZodObject> {
  readonly name: N;
  readonly data: S;
  readonly description: string;
}
export const defineLiveEvent = <const N extends string, S extends z.ZodObject>(d: LiveEventDef<N, S>) => d;

// packages/schemas/package.json: "exports": { ".": "./dist/index.js", "./examples/*": "./dist/examples/*.js" }
// src/index.ts NEVER re-exports src/examples/**.
