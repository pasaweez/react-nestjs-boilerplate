// The type assertions and `@ts-expect-error` lines are checked by `typecheck`, not by Vitest.
import { describe, expect, expectTypeOf, it } from 'vitest';
import { z } from 'zod';
import { eventCatalog, raise, raiser, type AppTypesOf } from './catalog.ts';
import { coreEvents } from './core.ts';
import { defineEvent } from './define.ts';

// Built on the core catalog, so the test holds whether or not examples are installed.
const fixture = {
  ...coreEvents,
  'note.created': defineEvent({
    raisedBy: 'app',
    summary: 'Test only.',
    data: z.object({ noteId: z.string(), ownerId: z.string() }),
    key: (d) => d.noteId,
    subject: (d) => d.ownerId,
  }),
};

describe('event catalog', () => {
  it('the core catalog has webhook.test and no app events', () => {
    expectTypeOf<keyof typeof coreEvents>().toEqualTypeOf<'webhook.test'>();
    expectTypeOf<AppTypesOf<typeof coreEvents>>().toEqualTypeOf<never>();
    expect(Object.keys(coreEvents)).toEqual(['webhook.test']);
    expect(Object.keys(eventCatalog)).toEqual(
      expect.arrayContaining(['webhook.test']),
    );
  });

  it('raise() accepts only app event types with their data shape', () => {
    const raiseFixture = raiser<typeof fixture>();
    const draft = raiseFixture('note.created', { noteId: 'n1', ownerId: 'u1' });
    expectTypeOf(draft).toEqualTypeOf<{
      readonly type: 'note.created';
      readonly data: { noteId: string; ownerId: string };
    }>();
    expect(draft).toEqual({
      type: 'note.created',
      data: { noteId: 'n1', ownerId: 'u1' },
    });

    // Compiled, never run.
    const rejected = () => {
      // @ts-expect-error wrong data shape
      raiseFixture('note.created', { noteId: 1, ownerId: 'u1' });
      // @ts-expect-error missing field
      raiseFixture('note.created', { noteId: 'n1' });
      // @ts-expect-error not in the catalog
      raiseFixture('note.deleted', { noteId: 'n1', ownerId: 'u1' });
      // @ts-expect-error written by events, not through the outbox
      raiseFixture('webhook.test', { endpointId: 'e1', message: 'hi' });
      // @ts-expect-error webhook.test is written by events, not raised by app
      raise('webhook.test', { endpointId: 'e1', message: 'hi' });
      // @ts-expect-error an app event must name its owner user
      defineEvent({
        raisedBy: 'app',
        summary: 'x',
        data: z.string(),
        key: (d) => d,
      });
    };
    expect(rejected).toBeTypeOf('function');
  });

  it('webhook.test checks its data and never reuses a key', () => {
    const def = eventCatalog['webhook.test'];
    const data = { endpointId: 'e1', message: 'hi' };
    expect(def.data.safeParse(data).success).toBe(true);
    expect(def.data.safeParse({ endpointId: '', message: 'hi' }).success).toBe(
      false,
    );
    expect(def.key(data)).toMatch(/^e1:/);
    expect(def.key(data)).not.toBe(def.key(data));
  });
});
