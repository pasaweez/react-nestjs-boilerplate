import type { EventCatalogShape } from './events/define.ts';
import { taskCompleted } from './examples/task-completed.ts';
import type { SocketEventCatalog } from './socket-events.ts';

export * from './examples/holidays.ts';
export * from './examples/tasks.ts';
export * from './examples/task-tools.ts';

/** Example events. */
export const exampleEvents = {
  'task.completed': taskCompleted,
} satisfies EventCatalogShape;

/** Example socket events. None exist yet. */
export const exampleSocketEvents = {} satisfies SocketEventCatalog;
