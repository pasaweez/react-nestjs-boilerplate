import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { openApiWebhooks } from './events/openapi-webhooks.ts';
import { asyncApiDocument } from './socket-events.ts';

describe('generated documents', () => {
  it('adds a channel, operation and message for each socket event', () => {
    const doc = asyncApiDocument({
      'thing.changed': {
        summary: 'Changed',
        data: z.object({ id: z.string() }),
      },
    });
    expect(Object.keys(doc.channels)).toEqual(['thing.changed']);
    expect(Object.keys(doc.operations)).toEqual(['thing.changed']);
    expect(doc.components.messages['thing.changed'].payload).toMatchObject({
      required: ['id'],
    });
  });

  it('adds a webhooks entry with the envelope for each catalog event', () => {
    const block = openApiWebhooks({
      'thing.done': {
        raisedBy: 'events',
        summary: 'Done',
        data: z.object({ id: z.string() }),
        key: (d) => String(d),
      },
    });
    expect(
      block['thing.done'].post.requestBody.content['application/json'].schema,
    ).toMatchObject({
      required: ['type', 'timestamp', 'data'],
      properties: { type: { const: 'thing.done' } },
    });
  });
});
