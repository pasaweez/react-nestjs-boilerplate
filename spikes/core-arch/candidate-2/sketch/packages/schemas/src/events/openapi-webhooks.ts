import { z } from 'zod';
import { eventCatalog, type EventType } from './catalog.js';
import type { EventDef } from './define.js';

/**
 * OpenAPI 3.1 `webhooks` block, derived from the catalog (P3 way A: passed in the
 * `createDocument` config; no `@ApiWebhook`, which also registers a live route).
 * Each entry documents the full Standard Webhooks payload and the three signature headers.
 */
export function openApiWebhooks(): Record<EventType, unknown> {
  const out = {} as Record<EventType, unknown>;
  for (const type of Object.keys(eventCatalog) as EventType[]) {
    const def = eventCatalog[type] as EventDef;
    const payload = z.object({ type: z.literal(type), timestamp: z.iso.datetime(), data: def.data });
    const { $schema: _drop, ...schema } = z.toJSONSchema(payload, { io: 'output', target: 'draft-2020-12' }) as Record<
      string,
      unknown
    >;
    out[type] = {
      post: {
        operationId: `webhook_${type.replace('.', '_')}`,
        summary: def.summary,
        description: def.audience === 'operator' ? 'Sent to the operator endpoint only.' : 'Sent to subscribed endpoints of the owner.',
        tags: ['webhooks'],
        parameters: [
          { in: 'header', name: 'webhook-id', required: true, schema: { type: 'string' } },
          { in: 'header', name: 'webhook-timestamp', required: true, schema: { type: 'string' } },
          // P3: Scalar drops angle-bracket text, so no `<...>` in descriptions.
          { in: 'header', name: 'webhook-signature', required: true, schema: { type: 'string' }, description: 'v1,base64 HMAC' },
        ],
        requestBody: { required: true, content: { 'application/json': { schema } } },
        responses: { '2XX': { description: 'Accepted. Any other status is retried.' } },
      },
    };
  }
  return out;
}
