// apps/api/src/webhooks/{endpoints.controller,system-endpoints.controller,events.client,inbound}.ts
import type { z } from 'zod';

/**
 * /v1/webhook-endpoints (GET, POST, DELETE :id, POST :id/test, GET :id/deliveries), session.
 *   POST validates eventTypes against subscribable(catalog.all(), 'user'); ownerId = session user.
 * GET /v1/webhook-event-types -> that list (web never hardcodes names). Not in SPEC: new route.
 * /internal/webhook-endpoints (same operations, internal token): ownerId = SYSTEM_OWNER,
 *   types = subscribable(..., 'system'). This is the operator path for user.created.
 */
export interface EventsClient {
  create(ownerId: string, input: { url: string; eventTypes: string[] }): Promise<{ id: string; secret: string }>;
  list(ownerId: string): Promise<Array<{ id: string; url: string; eventTypes: string[]; active: boolean }>>;
  remove(ownerId: string, id: string): Promise<void>;
  test(ownerId: string, id: string): Promise<void>;
  deliveries(ownerId: string, id: string): Promise<unknown[]>;
}

/** Inbound helper (core), used by E6. Raw body required: NestFactory.create(.., { rawBody: true }), bodyParser untouched. */
export interface VerifiedWebhook<T> {
  webhookId: string;
  body: T;
}
export declare class InboundWebhooks {
  /** 401 on bad signature/timestamp; 400 on schema failure */
  verify<S extends z.ZodType>(rawBody: Buffer, headers: Record<string, string>, secrets: string[], schema: S): VerifiedWebhook<z.infer<S>>;
}
// processed-webhook.repository.ts: recordOnce(tx: Tx, webhookId, sender): Promise<boolean>  // false = duplicate -> 200
