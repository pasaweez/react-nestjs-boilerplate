import { z } from 'zod';
import { defineEvent } from '../events/define.ts';

/** Example E5: api raises it in the transaction that completes the task. */
export const taskCompleted = defineEvent({
  raisedBy: 'app',
  summary: 'A task was completed.',
  data: z.object({
    taskId: z.string(),
    title: z.string(),
    completedAt: z.iso.datetime(),
    ownerId: z.string(),
  }),
  // A task that is reopened and completed again is a new event.
  key: (d) => `${d.taskId}:${d.completedAt}`,
  subject: (d) => d.ownerId,
});
