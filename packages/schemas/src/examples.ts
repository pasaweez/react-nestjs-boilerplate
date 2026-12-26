import type { EventCatalogShape } from './events/define.ts';
import { taskCompleted } from './examples/task-completed.ts';
import { taskReminder } from './examples/task-reminder.ts';
import { taskSocketEvents } from './examples/live-tasks.ts';
import type { SocketEventCatalog } from './socket-events.ts';

export * from './examples/attachments.ts';
export * from './examples/holidays.ts';
export * from './examples/live-tasks.ts';
export * from './examples/tasks.ts';
export * from './examples/task-tools.ts';

/** Example events. */
export const exampleEvents = {
  'task.completed': taskCompleted,
  'task.reminder': taskReminder,
} satisfies EventCatalogShape;

/** Example socket events. */
export const exampleSocketEvents = {
  ...taskSocketEvents,
} satisfies SocketEventCatalog;
