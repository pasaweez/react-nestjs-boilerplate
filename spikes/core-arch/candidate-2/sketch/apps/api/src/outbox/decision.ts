import type { EventDraft } from '@repo/schemas';

/**
 * The one shape a feature uses to write a business row and its events atomically:
 * a pure function returns a Decision, the feature's prisma-repository runs it inside
 * `db.transaction` and calls `appendEvents(tx, decision.events)`.
 */
export interface Decision<T> {
  readonly next: T;
  readonly events: readonly EventDraft[];
}
