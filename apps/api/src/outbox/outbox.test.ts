import { defineEvent } from '@repo/schemas';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { startTestApp } from '../testing.ts';
import { relayOutboxEvents } from './outbox.jobs.ts';
import {
  appendEvents,
  OutboxPrismaRepository,
} from './outbox.prisma-repository.ts';

const catalog = {
  'note.created': defineEvent({
    raisedBy: 'app',
    summary: 'Test only.',
    data: z.object({ noteId: z.string(), ownerId: z.string() }),
    key: (d) => d.noteId,
    subject: (d) => d.ownerId,
  }),
};
const draft = {
  type: 'note.created',
  data: { noteId: 'n1', ownerId: 'u1' },
};

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
}, 60_000);
beforeEach(() => test.db.client.outboxEvent.deleteMany());
afterAll(() => test.close());

const append = (drafts = [draft]) =>
  test.db.transaction((tx) => appendEvents(tx, drafts, catalog));
/** Past the `lockedUntil` of a row that was just written. */
const later = (ms = 10) => new Date(Date.now() + ms);

describe('outbox', () => {
  it('writes one row for a repeated event key', async () => {
    expect(await append()).toEqual({ appended: 1, duplicates: 0 });
    expect(await append()).toEqual({ appended: 0, duplicates: 1 });
    const rows = await test.db.client.outboxEvent.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      eventKey: 'note.created:n1',
      ownerId: 'u1',
      status: 'pending',
    });
  });

  it('refuses a type that is not an app event, and bad data', async () => {
    await expect(
      append([{ type: 'webhook.test', data: draft.data }]),
    ).rejects.toThrow('not an outbox event type');
    await expect(
      append([{ type: 'note.created', data: { noteId: 'n' } as never }]),
    ).rejects.toThrow();
    expect(await test.db.client.outboxEvent.count()).toBe(0);
  });

  it('adds the same job id again after a failure between add and mark', async () => {
    await append();
    const outbox = new OutboxPrismaRepository(test.db.client);
    const ids: unknown[] = [];
    let fail = true;
    const queue = {
      add: (_name: string, _data: unknown, options?: { jobId?: string }) => {
        ids.push(options?.jobId);
        if (!fail) return Promise.resolve(undefined as never);
        fail = false;
        return Promise.reject(new Error('crash after add'));
      },
    };
    const at = later();
    await expect(relayOutboxEvents(outbox, queue, () => at)).rejects.toThrow(
      'crash',
    );
    const [row] = await test.db.client.outboxEvent.findMany();
    expect(row.status).toBe('pending');
    // The lease still holds.
    await relayOutboxEvents(outbox, queue, () => later(1_000));
    expect(ids).toHaveLength(1);
    await relayOutboxEvents(outbox, queue, () => later(6_000));
    expect(ids).toEqual([row.eventId, row.eventId]);
    expect(await test.db.client.outboxEvent.findMany()).toMatchObject([
      { status: 'handed_off', attempts: 2 },
    ]);
  });

  it('deletes handed-off rows after 7 days', async () => {
    await append();
    const outbox = new OutboxPrismaRepository(test.db.client);
    const queue = { add: () => Promise.resolve(undefined as never) };
    await relayOutboxEvents(outbox, queue, () => later());
    await relayOutboxEvents(outbox, queue, () => later(6 * 86_400_000));
    expect(await test.db.client.outboxEvent.count()).toBe(1);
    await relayOutboxEvents(outbox, queue, () => later(8 * 86_400_000));
    expect(await test.db.client.outboxEvent.count()).toBe(0);
  });
});
