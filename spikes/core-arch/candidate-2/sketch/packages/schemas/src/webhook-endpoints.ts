import { z } from 'zod';
import { subscribableEventTypes } from './events/catalog.js';

/** Request and response schemas for `/v1/webhook-endpoints` (api, private) and events `/internal/endpoints`. */
export const createEndpointBody = z.object({
  url: z.url({ protocol: /^https$/ }).max(2048),
  eventTypes: subscribableEventTypes,
});
export const updateEndpointBody = createEndpointBody.partial().extend({ active: z.boolean().optional() });

export const endpointView = z.object({
  id: z.string(),
  url: z.string(),
  /** Stored subscriptions; may hold a type removed by examples:remove, so plain strings. */
  eventTypes: z.array(z.string()),
  active: z.boolean(),
  disabledAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
/** Returned once, on create and on secret rotation. */
export const endpointWithSecret = endpointView.extend({ secret: z.string().startsWith('whsec_') });

export const deliveryView = z.object({
  id: z.string(),
  webhookId: z.string(),
  eventType: z.string(),
  status: z.enum(['pending', 'delivered', 'dead']),
  attempts: z.number().int(),
  nextAttemptAt: z.iso.datetime({ offset: true }).nullable(),
  attemptLog: z.array(
    z.object({ at: z.iso.datetime({ offset: true }), statusCode: z.number().int().nullable(), error: z.string().nullable(), ms: z.number() }),
  ),
});

export const testDeliveryBody = z.object({ message: z.string().min(1).max(200).default('Hello from webhook.test') });
