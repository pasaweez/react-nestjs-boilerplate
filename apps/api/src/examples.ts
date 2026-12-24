import { TasksModule } from './examples/tasks/tasks.module.ts';
import type { ApiExamples } from './manifest.ts';

/** Example modules and jobs. */
export const apiExamples: ApiExamples = { modules: [TasksModule], jobs: [] };
