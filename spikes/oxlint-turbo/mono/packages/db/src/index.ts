import type { Area, AreaInput, Quake } from '@rnb/contracts';
import { SqliteRepo } from './sqlite.js';
import { MongoRepo } from './mongo.js';

export interface Repo {
  listQuakes(minMag: number): Promise<Quake[]>;
  insertQuake(q: Quake): Promise<void>;
  listAreas(): Promise<Area[]>;
  addArea(a: AreaInput): Promise<Area>;
  close(): Promise<void>;
}

export async function createRepo(
  type: 'sqlite' | 'mongodb',
  url: string,
  dbName = 'quakes',
): Promise<Repo> {
  return type === 'sqlite'
    ? new SqliteRepo(url)
    : MongoRepo.connect(url, dbName);
}
export { SqliteRepo, MongoRepo };
