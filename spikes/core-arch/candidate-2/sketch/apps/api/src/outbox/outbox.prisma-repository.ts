/**
 * The api half of the event path (SPEC 7.4 steps 1-3). Two parts:
 *  - `appendEvents(tx, drafts)`: what feature repositories call inside their own `db.transaction`.
 *  - `PrismaOutboxRepository` (OutboxRepository + OUTBOX_STORE token): claim / mark / purge for the relay. Only this file touches OutboxEvent.
 */
import { randomUUID } from 'node:crypto';
import { eventKeyOf, parseEvent, subjectOf, type EventDraft, type OutboxCatalogEvent } from '@repo/schemas';
import type { Db, Tx } from '../db/db.js';

/**
 * Write outbox rows in the caller's transaction. Requires a `Tx` (the outer client does not type-check).
 * Idempotent per eventKey: `INSERT ... ON CONFLICT("eventKey") DO NOTHING`, so a replayed producer
 * writes nothing and does not abort the caller's tx (SPEC E5 "A retried request writes no second event").
 * A real insert failure (not a conflict) throws and rolls back the business change (SPEC E5 rollback).
 */
export async function appendEvents(tx: Tx, drafts: readonly EventDraft[]): Promise<{ appended: number; duplicates: number }> {
  let appended = 0;
  for (const d of drafts) {
    // Widen first: with core only, EventDraft is `never` (no core app event), and this body must still compile.
    const e: OutboxCatalogEvent = d;
    const key = eventKeyOf(e);
    const now = new Date(); // bound as a parameter: Prisma's ISO format (P2 Q2a)
    const n = await tx.$executeRaw`
      INSERT INTO "OutboxEvent" ("id","eventId","eventType","eventKey","ownerId","payload","status","attempts","lockedUntil","createdAt")
      VALUES (${randomUUID()}, ${randomUUID()}, ${e.type}, ${key}, ${subjectOf(e)}, ${JSON.stringify(e.data)}, 'pending', 0, ${now}, ${now})
      ON CONFLICT("eventKey") DO NOTHING`;
    appended += n;
  }
  return { appended, duplicates: drafts.length - appended };
}

export interface ClaimedRow {
  readonly id: string;
  readonly eventId: string;
  readonly eventKey: string;
  readonly ownerId: string;
  readonly createdAt: Date;
  /** The lease this claim wrote. `markHandedOff` matches it. */
  readonly lockedUntil: Date;
  readonly parsed: ReturnType<typeof parseEvent>;
}

/** ADR-0027: interface + token in outbox.repository.ts; this class is the one implementation. */
export const OUTBOX_STORE = Symbol('OutboxStore');
export interface OutboxRepository {
  claimOne(now: Date, leaseUntil: Date): Promise<ClaimedRow | null>;
  markHandedOff(row: ClaimedRow, now: Date): Promise<void>;
  markInvalid(row: ClaimedRow, detail: string): Promise<void>;
  purgeHandedOff(before: Date, limit: number): Promise<number>;
}

export class PrismaOutboxRepository implements OutboxRepository {
  constructor(private readonly db: Db) {}

  /**
   * SPEC 7.4 step 2, observed 200/200 exactly-once across 2 processes through $queryRaw (P2 Q2b):
   *   UPDATE "OutboxEvent" SET "lockedUntil" = ${leaseUntil}, "attempts" = "attempts" + 1
   *   WHERE "id" = (SELECT "id" FROM "OutboxEvent" WHERE "status" = 'pending' AND "lockedUntil" < ${now}
   *                 ORDER BY "createdAt" LIMIT 1)
   *   RETURNING *
   * Single statement, so no interactive tx. Parses payload with the catalog (boundary).
   */
  async claimOne(_now: Date, _leaseUntil: Date): Promise<ClaimedRow | null> {
    throw new Error('not implemented');
  }

  /** Conditional on the lease we hold: WHERE id = ? AND status = 'pending' AND lockedUntil = claimed.lockedUntil. */
  async markHandedOff(_row: ClaimedRow, _now: Date): Promise<void> {
    throw new Error('not implemented');
  }

  /** Terminal state for a row whose payload failed the parse (producer bug). Logged at error level. */
  async markInvalid(_row: ClaimedRow, _detail: string): Promise<void> {
    throw new Error('not implemented');
  }

  /** DELETE handed_off rows older than `before` (7 days, SPEC 7.1). Bounded batch. */
  async purgeHandedOff(_before: Date, _limit: number): Promise<number> {
    throw new Error('not implemented');
  }
}
