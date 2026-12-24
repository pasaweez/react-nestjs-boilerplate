import { z } from 'zod';
import { jsonSchema } from '../json-schema.ts';
import { eventCatalog } from './catalog.ts';
import type { EventCatalogShape } from './define.ts';

const header = (name: string, description: string) => ({
  name,
  in: 'header' as const,
  required: true,
  description,
  schema: { type: 'string' as const },
});

/**
 * The OpenAPI 3.1 `webhooks` block: one entry per catalog event, with the Standard Webhooks
 * envelope and headers. Pure data, so no route is created.
 */
export const openApiWebhooks = (catalog: EventCatalogShape = eventCatalog) =>
  Object.fromEntries(
    Object.entries(catalog).map(([type, def]) => [
      type,
      {
        post: {
          operationId: `webhook_${type.replaceAll('.', '_')}`,
          summary: def.summary,
          description:
            'Sent to your endpoint, signed per Standard Webhooks. Verify the signature over the raw body.',
          tags: ['webhooks'],
          parameters: [
            header('webhook-id', 'Unique message id. The same on every retry.'),
            header('webhook-timestamp', 'Unix time in seconds.'),
            header(
              'webhook-signature',
              'Space-separated list of `v1,` signatures (base64 HMAC-SHA256).',
            ),
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: jsonSchema(
                  z.strictObject({
                    type: z.literal(type),
                    timestamp: z.iso.datetime(),
                    data: def.data,
                  }),
                  'output',
                ),
              },
            },
          },
          responses: {
            '2XX': { description: 'Delivery accepted.' },
            '410': { description: 'Gone. The endpoint is disabled.' },
          },
        },
      },
    ]),
  );
