import 'reflect-metadata';
import { Kysely, SqliteDialect } from 'kysely';
import BetterSqlite3 from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Database } from '../database/database';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

function memoryDb() {
  const sqlite = new BetterSqlite3(':memory:');
  sqlite.exec(readFileSync(new URL('../database/migrations/0001_init.sql', import.meta.url), 'utf8'));
  return new Kysely<Database>({ dialect: new SqliteDialect({ database: sqlite }) });
}

it('creates and gets a user', async () => {
  const service = new UsersService(new UsersRepository(memoryDb()));
  const user = await service.create({ name: 'Ann' });
  expect(await service.get(user.id)).toEqual(user);
});
