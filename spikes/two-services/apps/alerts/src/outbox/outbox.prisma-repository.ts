import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service.js";
import type { OutboxRepository, OutboxRow } from "./outbox.repository.js";
@Injectable()
export class PrismaOutboxRepository implements OutboxRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async claimNext(now: number, leaseMs: number): Promise<OutboxRow | null> {
    const row = await this.db.outbox.findFirst({ where: { status: "pending", lockedUntil: { lte: now } }, orderBy: { seq: "asc" } });
    if (!row) return null;
    const { count } = await this.db.outbox.updateMany({ where: { id: row.id, status: "pending", lockedUntil: { lte: now } }, data: { lockedUntil: now + leaseMs, attempts: { increment: 1 } } });
    return count ? { id: row.id, msgId: row.msgId, endpointId: row.endpointId, payload: row.payload, attempts: row.attempts + 1 } : null;
  }
  async markDelivered(id: string) { await this.db.outbox.update({ where: { id }, data: { status: "delivered" } }); }
}
