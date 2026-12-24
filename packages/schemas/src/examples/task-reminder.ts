import { z } from 'zod';
import { defineEvent } from '../events/define.ts';

/** Example E3: a timed job in api raises it before the due date. */
export const taskReminder = defineEvent({
  raisedBy: 'app',
  summary: 'A task is due within the next hour.',
  data: z.object({
    taskId: z.string(),
    title: z.string(),
    dueAt: z.iso.datetime(),
    ownerId: z.string(),
  }),
  // A new due date is a new event.
  key: (d) => `${d.taskId}:${d.dueAt}`,
  subject: (d) => d.ownerId,
});
