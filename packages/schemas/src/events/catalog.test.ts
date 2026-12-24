// The type assertions and `@ts-expect-error` lines are checked by `typecheck`, not by Vitest.
import { describe, expect, expectTypeOf, it } from 'vitest';
import { z } from 'zod';
import {
  eventCatalog,
  raise,
  raiser,
  type AppEventType,
  type EventType,
} from './catalog.ts';
import { defineEvent } from './define.ts';

const fixture = {
  ...eventCatalog,
  'note.created': defineEvent({
    raisedBy: 'app',
    summary: 'Test only.',
    data: z.object({ noteId: z.string(), ownerId: z.string() }),
    key: (d) => d.noteId,
    subject: (d) => d.ownerId,
  }),
};

describe('event catalog', () => {
  it('compiles with the empty examples map', () => {
    expectTypeOf<EventType>().toEqualTypeOf<'webhook.test'>();
    expectTypeOf<AppEventType>().toEqualTypeOf<never>();
    expect(Object.keys(eventCatalog)).toEqual(['webhook.test']);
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
      // @ts-expect-error the core catalog has no app events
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
