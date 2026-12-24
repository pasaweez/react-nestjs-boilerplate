import type { Generated, Selectable } from 'kysely';

export interface QuakesTable {
  id: Generated<number>;
  magnitude: number;
  place: string;
  time: number;
}
export type Quake = Selectable<QuakesTable>;
export type NewQuake = Omit<Quake, 'id'>;
