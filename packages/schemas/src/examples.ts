import type { EventCatalogShape } from './events/define.ts';
import type { SocketEventCatalog } from './socket-events.ts';

export * from './examples/tasks.ts';

/** Example events. None exist yet. */
export const exampleEvents = {} satisfies EventCatalogShape;

/** Example socket events. None exist yet. */
export const exampleSocketEvents = {} satisfies SocketEventCatalog;
