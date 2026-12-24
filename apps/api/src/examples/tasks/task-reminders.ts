import type { JobDef } from '../../jobs/jobs.ts';
import { raise } from '../../outbox/decision.ts';
import { TASKS_REPOSITORY, type TasksRepository } from './tasks.repository.ts';

export const REMINDER_LEAD_MS = 60 * 60_000;
const BATCH = 100;

/**
 * Example E3: raises `task.reminder` for each open task due within the lead time, once per due
 * date. A task whose due date passed while api was down gets none.
 */
export async function remindDueTasks(
  tasks: Pick<TasksRepository, 'remindDue'>,
  now = new Date(),
) {
  const window = {
    after: now,
    until: new Date(now.getTime() + REMINDER_LEAD_MS),
    limit: BATCH,
  };
  let count: number;
  do {
    // One short transaction per batch: requests wait while it holds the write lock.
    const reminded = await tasks.remindDue(window, (task) =>
      raise('task.reminder', {
        taskId: task.id,
        title: task.title,
        dueAt: task.dueAt.toISOString(),
        ownerId: task.ownerId,
      }),
    );
    count = reminded.length;
  } while (count === BATCH);
}

export const remindDueTasksJob: JobDef = {
  name: 'remind-due-tasks',
  every: 60_000,
  run: ({ get }) => remindDueTasks(get<TasksRepository>(TASKS_REPOSITORY)),
};
