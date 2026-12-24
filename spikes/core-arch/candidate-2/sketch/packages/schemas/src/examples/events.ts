import { z } from 'zod';
import { defineEvent } from '../events/define.js';

/** Example webhook events (E5). Deleted by `pnpm examples:remove`. */
export const exampleEvents = {
  'task.completed': defineEvent({
    audience: 'owner',
    raisedBy: 'app',
    summary: 'A task moved to status done.',
    data: z.object({
      taskId: z.string().min(1),
      title: z.string().min(1).max(200),
      completedAt: z.iso.datetime({ offset: true }),
      ownerId: z.string().min(1),
    }),
    // SPEC E5: eventKey = task.completed:<taskId>:<completedAt>
    key: (d) => `${d.taskId}:${d.completedAt}`,
    subject: (d) => d.ownerId,
  }),
} as const;
