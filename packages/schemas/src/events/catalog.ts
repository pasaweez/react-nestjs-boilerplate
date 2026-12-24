import type { z } from 'zod';
import { exampleEvents } from '../examples.ts';
import { coreEvents } from './core.ts';
import type { EventCatalogShape } from './define.ts';

/** The event catalog. Every list of event types in the repo is derived from it. */
export const eventCatalog = { ...coreEvents, ...exampleEvents } as const;
type Catalog = typeof eventCatalog;

export type AppTypesOf<C extends EventCatalogShape> = {
  [K in keyof C & string]: C[K]['raisedBy'] extends 'app' ? K : never;
}[keyof C & string];

export type DraftOf<C extends EventCatalogShape> = {
  [K in AppTypesOf<C>]: {
    readonly type: K;
    readonly data: z.output<C[K]['data']>;
  };
}[AppTypesOf<C>];

/** Generic over the catalog so the type tests can use a catalog that has `app` events. */
export const raiser =
  <C extends EventCatalogShape>() =>
  <T extends AppTypesOf<C>>(type: T, data: NoInfer<z.output<C[T]['data']>>) =>
    ({ type, data }) as DraftOf<C>;

export type EventType = keyof Catalog;
export type EventData<T extends EventType> = z.output<Catalog[T]['data']>;
export type AppEventType = AppTypesOf<Catalog>;
export type EventDraft = DraftOf<Catalog>;

/** Typed constructor for an outbox event. */
export const raise = raiser<Catalog>();
