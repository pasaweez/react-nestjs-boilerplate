import { z } from 'zod';
import type { SocketEventCatalog } from '../socket-events.ts';

/** Example E4. Small signals: the page loads the tasks again over HTTP. */
export const taskSocketEvents = {
  'task.changed': {
    summary: 'A task was created, changed or deleted.',
    data: z.object({ taskId: z.string() }),
  },
  'task.reminder': {
    summary: 'A task is due within the next hour.',
    data: z.object({ taskId: z.string(), dueAt: z.iso.datetime() }),
  },
} satisfies SocketEventCatalog;

export type TaskReminderSignal = z.infer<
  (typeof taskSocketEvents)['task.reminder']['data']
>;
