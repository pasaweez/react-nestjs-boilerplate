import { eventCatalog, type EventCatalogShape } from '@repo/schemas';
import { randomUUID } from 'node:crypto';
import type { DbClient, Tx } from '../db/db.ts';
import type {
  OutboxDraft,
  OutboxRepository,
  OutboxRow,
} from './outbox.repository.ts';

/**
 * Writes events in the caller's transaction. An event key that exists already is skipped.
 * Every date is bound from JS: SQLite compares them as text, and SQL `datetime()` uses another
 * format (spikes/core-p2). `catalog` is replaced only in tests.
 */
export async function appendEvents(
  tx: Tx,
  drafts: readonly OutboxDraft[],
  catalog: EventCatalogShape = eventCatalog,
) {
  let appended = 0;
  for (const draft of drafts) {
    const def = catalog[draft.type];
    if (def?.raisedBy !== 'app')
      throw new Error(`not an outbox event type: ${draft.type}`);
    const data = def.data.parse(draft.data);
    const now = new Date();
    appended += await tx.$executeRaw`
      INSERT INTO "OutboxEvent" ("id", "eventId", "eventType", "eventKey", "ownerId", "payload",
        "status", "attempts", "lockedUntil", "createdAt")
      VALUES (${randomUUID()}, ${randomUUID()}, ${draft.type},
        ${`${draft.type}:${def.key(data)}`}, ${def.subject(data)}, ${JSON.stringify(data)},
        'pending', 0, ${now}, ${now})
      ON CONFLICT ("eventKey") DO NOTHING`;
  }
  return { appended, duplicates: drafts.length - appended };
}

export class OutboxPrismaRepository implements OutboxRepository {
  private readonly db: DbClient;
  constructor(db: DbClient) {
    this.db = db;
  }

  async claimOne(now: Date, leaseMs: number) {
    const until = new Date(now.getTime() + leaseMs);
    const rows = await this.db.$queryRaw<OutboxRow[]>`
      UPDATE "OutboxEvent" SET "lockedUntil" = ${until}, "attempts" = "attempts" + 1
      WHERE "id" = (SELECT "id" FROM "OutboxEvent"
        WHERE "status" = 'pending' AND "lockedUntil" < ${now}
        ORDER BY "createdAt" LIMIT 1)
      RETURNING "id", "eventId", "eventType", "eventKey", "ownerId", "payload", "createdAt"`;
    return rows[0] ?? null;
  }

  async markHandedOff(id: string, now: Date) {
    await this.db.outboxEvent.update({
      where: { id },
      data: { status: 'handed_off', handedOffAt: now },
    });
  }

  async deleteHandedOffBefore(date: Date) {
    await this.db.outboxEvent.deleteMany({
      where: { status: 'handed_off', handedOffAt: { lt: date } },
    });
  }
}
