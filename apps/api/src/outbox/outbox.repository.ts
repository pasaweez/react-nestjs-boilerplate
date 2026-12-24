/** Loose on purpose: `appendEvents` checks it against the catalog. */
export interface OutboxDraft {
  readonly type: string;
  readonly data: unknown;
}

export interface OutboxRow {
  id: string;
  eventId: string;
  eventType: string;
  eventKey: string;
  ownerId: string;
  /** JSON text. */
  payload: string;
  createdAt: Date;
}

export interface OutboxRepository {
  /** Takes the oldest pending row whose lease ended, and leases it. */
  claimOne(now: Date, leaseMs: number): Promise<OutboxRow | null>;
  markHandedOff(id: string, now: Date): Promise<void>;
  deleteHandedOffBefore(date: Date): Promise<void>;
}

export const OUTBOX_REPOSITORY = Symbol('OUTBOX_REPOSITORY');
