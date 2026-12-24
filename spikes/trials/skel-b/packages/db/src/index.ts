import BetterSqlite3 from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { Kysely, SqliteDialect } from 'kysely';
import { sqliteAlertRepository } from './adapters/sqlite/alert.sqlite';
import type { AlertRepository } from './repositories/alert.repository';
import type { Database } from './database';
import { sqliteQuakeRepository } from './adapters/sqlite/quake.sqlite';
import type { QuakeRepository } from './repositories/quake.repository';
import { sqliteUserRepository } from './adapters/sqlite/user.sqlite';
import type { UserRepository } from './repositories/user.repository';
import { sqliteWatchAreaRepository } from './adapters/sqlite/watch-area.sqlite';
import type { WatchAreaRepository } from './repositories/watch-area.repository';

export type { Database } from './database';
export type { Alert } from './entities/alert.entity';
export type { Quake, NewQuake } from './entities/quake.entity';
export type { User } from './entities/user.entity';
export type { WatchArea, NewWatchArea } from './entities/watch-area.entity';
export type { AlertRepository, QuakeRepository, UserRepository, WatchAreaRepository };

export interface Repos {
  users: UserRepository;
  watchAreas: WatchAreaRepository;
  quakes: QuakeRepository;
  alerts: AlertRepository;
}

export function createDb(file = ':memory:'): Kysely<Database> {
  const sqlite = new BetterSqlite3(file);
  sqlite.exec(readFileSync(new URL('../migrations/sqlite/0001_init.sql', import.meta.url), 'utf8'));
  return new Kysely<Database>({ dialect: new SqliteDialect({ database: sqlite }) });
}

export function createRepos(db: Kysely<Database>): Repos {
  return {
    users: sqliteUserRepository(db),
    watchAreas: sqliteWatchAreaRepository(db),
    quakes: sqliteQuakeRepository(db),
    alerts: sqliteAlertRepository(db),
  };
}
