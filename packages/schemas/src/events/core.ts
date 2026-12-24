import { z } from 'zod';
import { defineEvent } from './define.ts';

/** Core events. They stay when the examples are removed. */
export const coreEvents = {
  'webhook.test': defineEvent({
    raisedBy: 'events',
    summary: 'A test delivery that the endpoint owner asked for.',
    data: z.object({
      endpointId: z.string().min(1),
      message: z.string().min(1),
    }),
    // Every test request is a new delivery, so the key is never reused.
    key: (d) => `${d.endpointId}:${crypto.randomUUID()}`,
  }),
} as const;
