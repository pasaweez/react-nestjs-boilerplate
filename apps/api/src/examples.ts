import { HolidaysModule } from './examples/holidays/holidays.module.ts';
import { TasksModule } from './examples/tasks/tasks.module.ts';
import type { ApiExamples } from './manifest.ts';

/** Example modules and jobs. */
export const apiExamples: ApiExamples = {
  modules: [TasksModule, HolidaysModule],
  jobs: [],
};
