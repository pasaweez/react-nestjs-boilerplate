import 'reflect-metadata';
import BetterSqlite3 from 'better-sqlite3';
import { Kysely, SqliteDialect } from 'kysely';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Database } from '../database/database';
import { UsersRepository } from '../users/users.repository';
import { WatchAreasRepository } from './watch-areas.repository';
import { WatchAreasService } from './watch-areas.service';

it('lists only the owner areas', async () => {
  const sqlite = new BetterSqlite3(':memory:');
  sqlite.exec(readFileSync(new URL('../database/migrations/0001_init.sql', import.meta.url), 'utf8'));
  const db = new Kysely<Database>({ dialect: new SqliteDialect({ database: sqlite }) });
  const users = new UsersRepository(db);
  const service = new WatchAreasService(new WatchAreasRepository(db));
  const a = await users.create('A');
  const b = await users.create('B');
  await service.create(a.id, { name: 'Tokyo', minMagnitude: 4 });
  await service.create(b.id, { name: 'Lima', minMagnitude: 5 });
  expect((await service.listByUser(a.id)).map((x) => x.name)).toEqual(['Tokyo']);
});
