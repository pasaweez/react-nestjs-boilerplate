import { z } from 'zod';
import { examples } from './examples.js';

/**
 * Socket.IO server-to-client events. Core has none; the gateway is core.
 * `apps/api/asyncapi.yaml` is GENERATED from this object (not hand-written), so it shrinks with K7.
 */
const coreSocketEvents = {} as const;
export const socketEvents = { ...coreSocketEvents, ...examples.socketEvents } as const;
export type SocketEventType = keyof typeof socketEvents & string;

/** Core `live-push` job payload. api consumes it and emits to room `user:<userId>`. */
export const livePushJob = z.object({
  userId: z.string().min(1),
  event: z.string().min(1),
  data: z.unknown(),
});
export type LivePushJob = z.output<typeof livePushJob>;
