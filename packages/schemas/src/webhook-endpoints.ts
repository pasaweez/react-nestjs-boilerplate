import { z } from 'zod';
import { eventCatalog } from './events/catalog.ts';
import type { EventCatalogShape } from './events/define.ts';

const catalog: EventCatalogShape = eventCatalog;
/** Events a user can subscribe to: those raised by the app. `webhook.test` is always delivered on test. */
export const subscribableEventTypes: readonly string[] = Object.keys(
  catalog,
).filter((type) => catalog[type].raisedBy === 'app');

export const MAX_WEBHOOK_ENDPOINTS = 5;

export const createWebhookEndpointSchema = z.strictObject({
  // Shape only. The events service owns the URL rules (https, SSRF).
  url: z.string().min(1).max(2048),
  // May be empty: with no app events in the catalog, a test-only endpoint is still useful.
  eventTypes: z
    .array(
      z.string().refine((type) => subscribableEventTypes.includes(type), {
        message: 'unknown or not subscribable event type',
      }),
    )
    .max(100)
    .transform((types) => [...new Set(types)]),
});
export type CreateWebhookEndpoint = z.infer<typeof createWebhookEndpointSchema>;

/** MongoDB ObjectId. Checked before an id goes into a URL path or a query. */
export const webhookEndpointIdSchema = z.string().regex(/^[0-9a-f]{24}$/);

export const webhookEndpointViewSchema = z.object({
  id: webhookEndpointIdSchema,
  url: z.string(),
  eventTypes: z.array(z.string()),
  active: z.boolean(),
  disabledAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type WebhookEndpointView = z.infer<typeof webhookEndpointViewSchema>;

/** The create response: the only time the secret is shown. */
export const createdWebhookEndpointSchema = webhookEndpointViewSchema.extend({
  secret: z.string(),
});
export type CreatedWebhookEndpoint = z.infer<
  typeof createdWebhookEndpointSchema
>;

export const webhookTestResultSchema = z.object({ webhookId: z.string() });
export type WebhookTestResult = z.infer<typeof webhookTestResultSchema>;

export const webhookDeliveryViewSchema = z.object({
  id: z.string(),
  eventType: z.string(),
  /** `dead`: every attempt failed. */
  status: z.enum(['pending', 'delivered', 'dead']),
  attempts: z.int(),
  createdAt: z.iso.datetime(),
  deliveredAt: z.iso.datetime().nullable(),
  attemptLog: z.array(
    z.object({
      at: z.iso.datetime(),
      statusCode: z.int().nullable(),
      error: z.string().nullable(),
      ms: z.number(),
    }),
  ),
});
export type WebhookDeliveryView = z.infer<typeof webhookDeliveryViewSchema>;
