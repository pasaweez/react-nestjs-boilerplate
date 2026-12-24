import { HolidaysModule } from './examples/holidays/holidays.module.ts';
import { remindDueTasksJob } from './examples/tasks/task-reminders.ts';
import { TasksModule } from './examples/tasks/tasks.module.ts';
import type { ApiExamples } from './manifest.ts';

/** Example modules and jobs. */
export const apiExamples: ApiExamples = {
  modules: [TasksModule, HolidaysModule],
  jobs: [remindDueTasksJob],
};
