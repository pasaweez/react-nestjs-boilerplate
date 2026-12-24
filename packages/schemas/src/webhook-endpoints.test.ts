import { describe, expect, it } from 'vitest';
import {
  createWebhookEndpointSchema,
  webhookEndpointIdSchema,
} from './webhook-endpoints.ts';

describe('webhook endpoint schemas', () => {
  it('refuses unknown types, webhook.test, unknown keys and non-ObjectId ids', () => {
    const url = 'https://example.com/hook';
    const ok = (body: object) =>
      createWebhookEndpointSchema.safeParse(body).success;
    expect(ok({ url, eventTypes: [] })).toBe(true);
    expect(ok({ url, eventTypes: ['nope'] })).toBe(false);
    expect(ok({ url, eventTypes: ['webhook.test'] })).toBe(false);
    expect(ok({ url, eventTypes: [], ownerId: 'someone' })).toBe(false);
    expect(webhookEndpointIdSchema.safeParse('a'.repeat(24)).success).toBe(
      true,
    );
    expect(webhookEndpointIdSchema.safeParse('..').success).toBe(false);
  });
});
