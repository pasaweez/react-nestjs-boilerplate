export const EVENTS_REPOSITORY = Symbol("EventsRepository");
export interface EventsRepository {
  /** one transaction: event row + one outbox row per endpoint of the user. Retries on P2034. */
  recordEvent(e: { userId: string; seq: number; run: string }): Promise<{ outboxCount: number }>;
}
