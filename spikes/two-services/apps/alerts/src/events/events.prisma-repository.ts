import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service.js";
import type { EventsRepository } from "./events.repository.js";
@Injectable()
export class PrismaEventsRepository implements EventsRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async recordEvent(e: { userId: string; seq: number; run: string }) {
    for (let i = 0; ; i++) {
      try {
        return await this.db.$transaction(async (tx) => {
          await tx.alertEvent.create({ data: e });
          const eps = await tx.endpoint.findMany({ where: { userId: e.userId } });
          for (const ep of eps) await tx.outbox.create({ data: { msgId: `msg_${e.run}_${e.seq}_${ep.id}`, endpointId: ep.id, payload: JSON.stringify({ type: "alert.created", data: e }), seq: e.seq } });
          return { outboxCount: eps.length };
        });
      } catch (err: any) { if (err?.code === "P2034" && i < 8) continue; throw err; }
    }
  }
}
