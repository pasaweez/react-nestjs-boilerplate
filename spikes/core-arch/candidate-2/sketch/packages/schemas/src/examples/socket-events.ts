import { z } from 'zod';

/** Example Socket.IO events (E3, E4). Source for the generated `apps/api/asyncapi.json`. */
export const exampleSocketEvents = {
  'task.changed': z.object({
    taskId: z.string(),
    change: z.enum(['created', 'updated', 'deleted', 'completed']),
    updatedAt: z.iso.datetime({ offset: true }),
  }),
  'task.reminder': z.object({ taskId: z.string(), title: z.string(), dueAt: z.iso.datetime({ offset: true }) }),
} as const;
