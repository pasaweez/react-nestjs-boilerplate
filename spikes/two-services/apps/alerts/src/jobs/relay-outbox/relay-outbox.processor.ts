// Outbox relay (ADR-0033): atomic claim, sign with standardwebhooks, POST, mark delivered. Loop lives in the worker entry.
import { Inject, Injectable } from "@nestjs/common";
import { Webhook } from "standardwebhooks";
import { PrismaService } from "../../common/prisma.service.js";
import { OUTBOX_REPOSITORY, type OutboxRepository } from "../../outbox/outbox.repository.js";
import { config } from "../../config.js";
@Injectable()
export class RelayOutbox {
  constructor(@Inject(OUTBOX_REPOSITORY) private outbox: OutboxRepository, @Inject(PrismaService) private db: PrismaService) {}
  async tick(): Promise<boolean> {
    const row = await this.outbox.claimNext(Date.now(), config.leaseMs);
    if (!row) return false;
    const ep = await this.db.endpoint.findUnique({ where: { id: row.endpointId } });
    if (!ep) return true;
    const ts = new Date(); const sig = new Webhook(ep.secret).sign(row.msgId, ts, row.payload);
    const r = await fetch(ep.url, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", "webhook-id": row.msgId, "webhook-timestamp": String(Math.floor(ts.getTime() / 1000)), "webhook-signature": sig }, body: row.payload }).catch(() => null);
    if (r && r.status >= 200 && r.status < 300) await this.outbox.markDelivered(row.id);
    return true;
  }
}
