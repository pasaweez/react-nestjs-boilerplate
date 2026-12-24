// Mirrors the body of appendEvents (sketch/apps/api/src/outbox/outbox.prisma-repository.ts) with a stub tx,
// so the core-only state (EventDraft = never) is typechecked too.
import { eventKeyOf, subjectOf, type EventDraft, type OutboxCatalogEvent } from '../sketch/packages/schemas/src/events/catalog.js';

type Tx = { $executeRaw(q: TemplateStringsArray, ...v: unknown[]): Promise<number>; readonly __tx: true };

export async function appendEvents(tx: Tx, drafts: readonly EventDraft[]): Promise<{ appended: number; duplicates: number }> {
  let appended = 0;
  for (const d of drafts) {
    const e: OutboxCatalogEvent = d;
    const key = eventKeyOf(e);
    const now = new Date();
    appended += await tx.$executeRaw`INSERT ... VALUES (${e.type}, ${key}, ${subjectOf(e)}, ${JSON.stringify(e.data)}, ${now}) ON CONFLICT DO NOTHING`;
  }
  return { appended, duplicates: drafts.length - appended };
}
