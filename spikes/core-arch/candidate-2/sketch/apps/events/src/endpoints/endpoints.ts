/**
 * events HTTP (internal only; every route needs `x-internal-token`, K2). Nest + Fastify, one global guard
 * that checks the token on every path (no @Public in events). Business rules below are pure.
 */
import type { createEndpointBody, updateEndpointBody } from '@repo/schemas';
import type { z } from 'zod';

export const MAX_ENDPOINTS_PER_USER = 5;
/** Fixed ObjectId of the single operator endpoint, so the boot reconcile is an idempotent upsert. */
export const OPERATOR_ENDPOINT_ID = '000000000000000000000001';

export type CreateEndpoint = z.output<typeof createEndpointBody>;
export type UpdateEndpoint = z.output<typeof updateEndpointBody>;

/**
 * Service (endpoints.service.ts), owner-scoped. Every query filters `scope: 'owner', ownerId`; a foreign
 * id is 404, never 403.
 *   create(ownerId, body):  count < MAX else 409; await assertWebhookUrl(body.url) -> 400 {code}; secret = 'whsec_' + 24 random bytes b64
 *   update(ownerId, id, body): url change re-runs assertWebhookUrl; active=true clears disabledAt
 *   rotateSecret: secrets = [new, ...old].slice(0, 2)   // verifier tries each (security.md 3.2 rotation)
 *   sendTest(ownerId, id, { message }): insert one Delivery { eventType: 'webhook.test', eventKey: eventKeyOf(...),
 *     payload: toWebhookPayload({ type:'webhook.test', data:{ endpointId:id, message } }, now) } -> relay sends it
 */
export interface EndpointsService {
  list(ownerId: string): Promise<unknown[]>;
  create(ownerId: string, body: CreateEndpoint): Promise<unknown>;
  update(ownerId: string, id: string, body: UpdateEndpoint): Promise<unknown>;
  remove(ownerId: string, id: string): Promise<void>;
  rotateSecret(ownerId: string, id: string): Promise<unknown>;
  sendTest(ownerId: string, id: string, message: string): Promise<{ deliveryId: string }>;
}

/**
 * Operator endpoint from env (OPERATOR_WEBHOOK_URL, OPERATOR_WEBHOOK_SECRET, OPERATOR_WEBHOOK_EVENTS).
 * Pure plan; the boot code applies it with one upsert by OPERATOR_ENDPOINT_ID.
 *   env unset -> { kind: 'deactivate' }  (row kept with active=false, so its deliveries stay readable)
 *   env set   -> { kind: 'upsert', url, secrets: [secret], eventTypes: types whose audience is 'operator' ∩ env list }
 * SSRF: assertWebhookUrl runs at boot too (fails boot on a blocked URL) and at every send.
 */
export type OperatorPlan = { kind: 'deactivate' } | { kind: 'upsert'; url: string; secrets: string[]; eventTypes: string[] };
export function planOperatorEndpoint(_env: { url?: string; secret?: string; events?: string }): OperatorPlan {
  throw new Error('not implemented');
}
