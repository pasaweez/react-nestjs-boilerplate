import { z } from 'zod';
import { defineEvent } from './define.js';

/**
 * Core webhook events. They stay after `pnpm examples:remove`.
 * To add one: add an entry here. Everything else (outbox typing, subscription enum,
 * OpenAPI `webhooks`, fan-out routing) derives from this object.
 */
export const coreEvents = {
  /**
   * Raised by the SQLite trigger `user_created_outbox` (apps/api/prisma/triggers/user_created_outbox.sql),
   * so it commits with the user row on every Better Auth create path (P1).
   * The trigger's `json_object(...)` must produce exactly this shape; a test parses a real row.
   */
  'user.created': defineEvent({
    audience: 'operator',
    raisedBy: 'trigger',
    summary: 'A user signed up. Sent to the operator endpoint only.',
    data: z.object({ id: z.string().min(1), email: z.email(), name: z.string().nullable() }),
    key: (d) => d.id,
    subject: (d) => d.id,
  }),
  /** Written by events for `POST /v1/webhook-endpoints/{id}/test`. No api outbox row (SPEC 7.2). */
  'webhook.test': defineEvent({
    audience: 'owner',
    raisedBy: 'events',
    summary: 'A test delivery that the endpoint owner asked for.',
    data: z.object({ endpointId: z.string().min(1), message: z.string().min(1) }),
    key: (d) => `${d.endpointId}:${crypto.randomUUID()}`,
  }),
} as const;
