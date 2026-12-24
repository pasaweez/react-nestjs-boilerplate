import BetterSqlite3 from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { Kysely, SqliteDialect } from 'kysely';
import { sqliteAlertRepository } from './alerts/alert.sqlite';
import type { AlertRepository } from './alerts/alert.repository';
import type { Database } from './database';
import { sqliteQuakeRepository } from './quakes/quake.sqlite';
import type { QuakeRepository } from './quakes/quake.repository';
import { sqliteUserRepository } from './users/user.sqlite';
import type { UserRepository } from './users/user.repository';
import { sqliteWatchAreaRepository } from './watch-areas/watch-area.sqlite';
import type { WatchAreaRepository } from './watch-areas/watch-area.repository';

export type { Database } from './database';
export type { Alert } from './alerts/alert.entity';
export type { Quake, NewQuake } from './quakes/quake.entity';
export type { User } from './users/user.entity';
export type { WatchArea, NewWatchArea } from './watch-areas/watch-area.entity';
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
