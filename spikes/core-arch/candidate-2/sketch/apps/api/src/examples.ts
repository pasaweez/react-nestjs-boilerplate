// The only api file outside examples/ that imports from examples/ (Oxlint no-restricted-imports).
// `pnpm examples:remove` replaces this whole file with:
//   export { noExamples as examples } from './manifest.js';
import type { ApiExamples } from './manifest.js';
import { HolidaysModule } from './examples/holidays/holidays.module.js';
import { LiveTasksModule } from './examples/live-tasks/live-tasks.module.js';
import { scanDueTasks, sendReminder } from './examples/reminders/reminder.jobs.js';
import { TasksModule } from './examples/tasks/tasks.module.js';
import { TriageModule } from './examples/triage/triage.module.js';

export const examples: ApiExamples = {
  modules: [TasksModule, HolidaysModule, LiveTasksModule, TriageModule],
  jobs: [scanDueTasks, sendReminder],
};
