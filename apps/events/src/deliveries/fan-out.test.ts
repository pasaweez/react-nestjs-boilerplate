import { defineEvent } from '@repo/schemas';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { DeliveriesRepository } from './deliveries.repository.ts';
import { fanOut } from './fan-out.ts';

const catalog = {
  'note.created': defineEvent({
    raisedBy: 'app',
    summary: 'Test only.',
    data: z.object({ noteId: z.string() }),
    key: (d) => d.noteId,
    subject: () => 'u1',
  }),
};
const job = {
  eventId: 'e1',
  type: 'note.created',
  eventKey: 'note.created:n1',
  ownerId: 'u1',
  data: { noteId: 'n1' },
  occurredAt: '2026-01-01T00:00:00.000Z',
};

/** `a` has a row already, as after a run that stopped halfway. */
function store() {
  const rows = new Set(['a']);
  const repository = {
    subscribedEndpointIds: () => Promise.resolve(['a', 'b']),
    insert: ({ endpointId }: { endpointId: string }) => {
      const created = !rows.has(endpointId);
      rows.add(endpointId);
      return Promise.resolve(created);
    },
  } as unknown as DeliveriesRepository;
  return { rows, repository };
}

describe('fanOut', () => {
  it('skips the rows that exist and writes the rest', async () => {
    const { rows, repository } = store();
    expect(await fanOut(job, repository, catalog)).toEqual({
      inserted: 1,
    });
    expect([...rows]).toEqual(['a', 'b']);
  });

  it('throws on an unknown type, bad data and a bad job, and writes nothing', async () => {
    const { rows, repository } = store();
    for (const bad of [
      { ...job, type: 'constructor' },
      { ...job, type: 'gone.event' },
      { ...job, data: {} },
      {},
    ])
      await expect(fanOut(bad, repository, catalog)).rejects.toThrow();
    expect([...rows]).toEqual(['a']);
  });
});
