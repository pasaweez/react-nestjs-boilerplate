import { Inject, Injectable } from "@nestjs/common";
import { Queue } from "bullmq";
import { EvaluateJob, LIVE_PUSH_QUEUE, type LivePush } from "@rnb/contracts";
import { EVENTS_REPOSITORY, type EventsRepository } from "../../events/events.repository.js";
@Injectable()
export class EvaluateRules {
  constructor(@Inject(EVENTS_REPOSITORY) private events: EventsRepository) {}
  async handle(data: unknown, livePush: Queue) {
    const j = EvaluateJob.parse(data);
    await this.events.recordEvent(j); // event + outbox rows in one Mongo transaction
    const msg: LivePush = { id: `${j.run}-${j.seq}`, userId: j.userId, seq: j.seq, run: j.run, sentAt: Date.now() };
    await livePush.add("alert", msg, { jobId: msg.id, removeOnComplete: true, attempts: 3 });
  }
}
