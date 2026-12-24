import type { EventDraft } from '@repo/schemas';

export { raise } from '@repo/schemas';

/** What a pure feature function returns: the next state and the events it caused. */
export interface Decision<T> {
  readonly next: T;
  readonly events: readonly EventDraft[];
}
