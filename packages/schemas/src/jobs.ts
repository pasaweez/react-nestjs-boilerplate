import { z } from 'zod';

/** api adds it (job id = eventId), events consumes it. */
export const FAN_OUT_QUEUE = 'fan-out-event';

export const fanOutEventJobSchema = z.object({
  eventId: z.string().min(1),
  type: z.string().min(1),
  eventKey: z.string().min(1),
  ownerId: z.string().min(1),
  data: z.unknown(),
  occurredAt: z.iso.datetime(),
});
export type FanOutEventJob = z.infer<typeof fanOutEventJobSchema>;
