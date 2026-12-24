import 'reflect-metadata';
import BetterSqlite3 from 'better-sqlite3';
import { Kysely, SqliteDialect } from 'kysely';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Database } from '../database/database';
import { QuakesRepository } from './quakes.repository';
import { QuakesService } from './quakes.service';

it('lists recent quakes, newest first, respecting the limit', async () => {
  const sqlite = new BetterSqlite3(':memory:');
  sqlite.exec(readFileSync(new URL('../database/migrations/0001_init.sql', import.meta.url), 'utf8'));
  const repo = new QuakesRepository(new Kysely<Database>({ dialect: new SqliteDialect({ database: sqlite }) }));
  for (let i = 1; i <= 3; i++) await repo.insert({ magnitude: 4, place: `q${i}`, time: i });
  const list = await new QuakesService(repo).listRecent(2);
  expect(list.map((q) => q.place)).toEqual(['q3', 'q2']);
});
