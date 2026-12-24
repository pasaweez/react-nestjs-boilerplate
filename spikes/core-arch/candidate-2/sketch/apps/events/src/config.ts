import { z } from 'zod';
import { RETRY_SCHEDULE_MS } from './deliveries/attempt.js';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  EVENTS_PORT: z.coerce.number().int().default(3001),
  EVENTS_DATABASE_URL: z.string().startsWith('mongodb://'),
  REDIS_URL: z.url(),
  INTERNAL_TOKEN: z.string().min(32),
  OPERATOR_WEBHOOK_URL: z.url().optional(),
  OPERATOR_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
  OPERATOR_WEBHOOK_EVENTS: z.string().optional(),
  DELIVERY_CONCURRENCY: z.coerce.number().int().min(1).max(64).default(8),
  /** Test only: comma-separated ms list, e.g. "0,50,50,50" for K3 "Receiver down, then up". */
  DELIVERY_RETRY_SCHEDULE_MS: z.string().optional(),
  /** Test only: host:port pairs that skip SSRF IP rules. Refused in production. */
  SSRF_TEST_ALLOW: z.string().optional(),
});

export type EventsConfig = z.output<typeof schema> & { readonly retrySchedule: readonly number[] };

export function parseEventsConfig(env: Record<string, string | undefined>): EventsConfig {
  const c = schema.parse(env);
  if (c.NODE_ENV === 'production' && (c.SSRF_TEST_ALLOW || c.DELIVERY_RETRY_SCHEDULE_MS)) throw new Error('test-only settings in production');
  const retrySchedule = c.DELIVERY_RETRY_SCHEDULE_MS ? c.DELIVERY_RETRY_SCHEDULE_MS.split(',').map(Number) : RETRY_SCHEDULE_MS;
  return { ...c, retrySchedule };
}

export const loadEventsConfig = () => parseEventsConfig(process.env);
