// Typechecks the outbox call-site shape without Prisma: Tx is opaque, appendEvents needs one.
import { raise, type EventDraft } from '../sketch/packages/schemas/src/events/catalog.js';

declare const txBrand: unique symbol;
type Tx = { readonly [txBrand]: true };
declare function appendEvents(tx: Tx, drafts: readonly EventDraft[]): Promise<{ appended: number; duplicates: number }>;
declare function transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;

interface Decision<T> {
  readonly next: T;
  readonly events: readonly EventDraft[];
}
type Task = { id: string; title: string; status: 'todo' | 'doing' | 'done'; completedAt: string | null; ownerId: string };

function decideStatus(prev: Task, status: Task['status'], now: string): Decision<Task> {
  if (prev.status === status) return { next: prev, events: [] };
  const completedAt = status === 'done' ? now : null;
  const next = { ...prev, status, completedAt };
  const events =
    status === 'done' ? [raise('task.completed', { taskId: prev.id, title: prev.title, completedAt: now, ownerId: prev.ownerId })] : [];
  return { next, events };
}

export async function callSite(prev: Task) {
  return transaction(async (tx) => {
    const d = decideStatus(prev, 'done', new Date().toISOString());
    await appendEvents(tx, d.events);
    return d.next;
  });
}

// @ts-expect-error appendEvents cannot run outside a transaction
appendEvents(undefined, []);
