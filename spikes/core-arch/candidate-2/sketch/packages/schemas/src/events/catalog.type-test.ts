// Compile-time contract of the core catalog. Runs under `tsc --noEmit`. Uses core types only,
// so it still compiles after `pnpm examples:remove` (checked in a temp copy, see DESIGN.md).
import { z } from 'zod';
import { defineEvent } from './define.js';
import { raise, subscribableEventTypes, type OwnerEventType } from './catalog.js';

// @ts-expect-error user.created is raised by the SQLite trigger only
raise('user.created', { id: 'u1', email: 'a@example.com', name: null });

// @ts-expect-error webhook.test is written by events only
raise('webhook.test', { endpointId: 'e1', message: 'hi' });

const subscribable: OwnerEventType = 'webhook.test';
void subscribable;
// @ts-expect-error a user cannot subscribe to an operator event
const bad: OwnerEventType = 'user.created';
void bad;

export const runtimeCheck = () => subscribableEventTypes.safeParse(['user.created']).success === false;

// @ts-expect-error an outbox event (app or trigger) must name its subject user
defineEvent({ audience: 'owner', raisedBy: 'app', summary: 'x', data: z.object({ a: z.string() }), key: (d) => d.a });
