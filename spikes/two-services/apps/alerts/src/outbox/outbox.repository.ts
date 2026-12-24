export const OUTBOX_REPOSITORY = Symbol("OutboxRepository");
export interface OutboxRow { id: string; msgId: string; endpointId: string; payload: string; attempts: number }
export interface OutboxRepository {
  /** atomic claim with lease; null when nothing is claimable */
  claimNext(now: number, leaseMs: number): Promise<OutboxRow | null>;
  markDelivered(id: string): Promise<void>;
}
