import { z } from 'zod';
import { pageQuery, pageSchema } from '../page.ts';

export const MAX_TASKS_PER_USER = 500;

export const taskStatusSchema = z.enum(['todo', 'doing', 'done']);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

const title = z.string().trim().min(1).max(200);
export const dueTimeSchema = z.iso
  .datetime({ offset: true })
  // An offset can move year 0000 or 9999 out of range in UTC; the response schema refuses that.
  // zod runs this on a bad format too. The year is then NaN, which passes, and only the format fails.
  .refine((v) => {
    const year = new Date(v).getUTCFullYear();
    return !(year < 0 || year > 9999);
  }, 'Out of range');
const dueAt = dueTimeSchema.nullable();

// Strict: `ownerId`, `completedAt` and other server fields are refused, not ignored.
export const createTaskSchema = z.strictObject({
  title,
  status: taskStatusSchema.default('todo'),
  dueAt: dueAt.optional(),
});
export type CreateTask = z.infer<typeof createTaskSchema>;

/** An absent field keeps its value. No defaults here: they would overwrite on a partial update. */
export const updateTaskSchema = z.strictObject({
  title: title.optional(),
  status: taskStatusSchema.optional(),
  dueAt: dueAt.optional(),
});
export type UpdateTask = z.infer<typeof updateTaskSchema>;

export const taskSchema = z.object({
  id: z.string(),
  ownerId: z.string(),
  title: z.string(),
  status: taskStatusSchema,
  dueAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Task = z.infer<typeof taskSchema>;

export const taskPageSchema = pageSchema(taskSchema);

export const taskQuerySchema = z.strictObject({
  state: z
    .enum(['open', 'done'])
    .optional()
    .describe('`open` is to do and doing. Absent: all.'),
  ...pageQuery,
});
export type TaskQuery = z.infer<typeof taskQuerySchema>;
