import type { NewQuake, Quake } from '../entities/quake.entity';

export interface QuakeRepository {
  insert(quake: NewQuake): Promise<Quake>;
  get(id: number): Promise<Quake | undefined>;
  listRecent(limit: number): Promise<Quake[]>;
}
