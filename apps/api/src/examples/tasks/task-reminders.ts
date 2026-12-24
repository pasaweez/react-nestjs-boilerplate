import { setImmediate } from 'node:timers/promises';
import type { JobDef } from '../../jobs/jobs.ts';
import { LiveGateway } from '../../live/live.gateway.ts';
import { raise } from '../../outbox/decision.ts';
import { TASKS_REPOSITORY, type TasksRepository } from './tasks.repository.ts';

export const REMINDER_LEAD_MS = 60 * 60_000;
const BATCH = 100;

/**
 * Example E3: raises `task.reminder` for each open task due within the lead time, once per due
 * date, and tells the open pages of the owner. A task whose due date passes before the next scan gets none.
 */
export async function remindDueTasks(
  tasks: Pick<TasksRepository, 'remindDue'>,
  live: Pick<LiveGateway, 'send'>,
  now = new Date(),
) {
  const window = {
    after: now,
    until: new Date(now.getTime() + REMINDER_LEAD_MS),
    limit: BATCH,
  };
  let count: number;
  do {
    const reminded = await tasks.remindDue(window, (task) =>
      raise('task.reminder', {
        taskId: task.id,
        title: task.title,
        dueAt: task.dueAt.toISOString(),
        ownerId: task.ownerId,
      }),
    );
    count = reminded.length;
    for (const { id, ownerId, dueAt } of reminded)
      await live.send(ownerId, 'task.reminder', {
        taskId: id,
        dueAt: dueAt.toISOString(),
      });
    // SQLite runs on this thread: let waiting requests in between two batches.
    await setImmediate();
  } while (count === BATCH);
}

export const remindDueTasksJob: JobDef = {
  name: 'remind-due-tasks',
  every: 60_000,
  run: ({ get }) =>
    remindDueTasks(get<TasksRepository>(TASKS_REPOSITORY), get(LiveGateway)),
};
