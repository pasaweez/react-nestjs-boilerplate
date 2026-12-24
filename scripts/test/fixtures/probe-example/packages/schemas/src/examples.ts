import type { EventCatalogShape } from './events/define.ts';
import { probeCreated, probeSchema } from './examples/probe.ts';
import type { SocketEventCatalog } from './socket-events.ts';

export * from './examples/probe.ts';

export const exampleEvents = {
  'probe.created': probeCreated,
} satisfies EventCatalogShape;

export const exampleSocketEvents = {
  'probe.changed': { summary: 'Test only.', data: probeSchema },
} satisfies SocketEventCatalog;
