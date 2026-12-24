import { z } from 'zod';

/**
 * `fan-out-event` job: api relay -> events worker. BullMQ job id = eventId (UUID, no `:`).
 * `data` stays `unknown` on the wire; the worker parses it with `parseEvent` (boundary).
 */
export const fanOutEventJob = z.object({
  eventId: z.uuid(),
  type: z.string().min(1),
  eventKey: z.string().min(1),
  /** Subject user (api user id). For owner events it selects the endpoints. */
  ownerId: z.string().min(1),
  occurredAt: z.iso.datetime({ offset: true }),
  data: z.unknown(),
});
export type FanOutEventJob = z.output<typeof fanOutEventJob>;

export const QUEUES = {
  fanOutEvent: 'fan-out-event',
  livePush: 'live-push',
  /** One queue for all timed ticks of one app; job name = scheduler id. See apps/api/src/jobs/jobs.ts. */
  apiSchedules: 'api-schedules',
  eventsSchedules: 'events-schedules',
} as const;
