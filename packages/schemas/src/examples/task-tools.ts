import { z } from 'zod';
import { taskStatusSchema } from './tasks.ts';

/** Inputs of the MCP tools (example E7). `create_task` uses `createTaskSchema`. */
export const listTasksSchema = z.strictObject({
  status: taskStatusSchema.optional(),
  dueBefore: z.iso
    .datetime({ offset: true })
    .optional()
    .describe('Only tasks with a due date before this time.'),
});

export const completeTaskSchema = z.strictObject({
  taskId: z.string().min(1).max(100).describe('The `id` from list_tasks.'),
});
