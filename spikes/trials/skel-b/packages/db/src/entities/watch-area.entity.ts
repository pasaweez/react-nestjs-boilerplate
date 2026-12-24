import type { Generated, Selectable } from 'kysely';

export interface WatchAreasTable {
  id: Generated<number>;
  userId: number;
  name: string;
  minMagnitude: number;
}
export type WatchArea = Selectable<WatchAreasTable>;
export type NewWatchArea = Omit<WatchArea, 'id'>;
