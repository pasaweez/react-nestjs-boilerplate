import { Kysely, SqliteDialect, sql } from "kysely";
import Database from "better-sqlite3";
import { rmSync } from "node:fs";
import type { DataLayer } from "../shared/domain.js";
import { sqliteInit, sqlitePath } from "../shared/env.js";
import { makeRepos, type Codec, type Schema } from "./common.js";

const codec: Codec = { toTs: (d) => d.getTime(), isUnique: (e) => String((e as { code?: string })?.code).startsWith("SQLITE_CONSTRAINT") };

export async function setupSqlite(cand: string) {
  for (const s of ["", "-wal", "-shm"]) rmSync(sqlitePath(cand) + s, { force: true });
  const raw = new Database(sqlitePath(cand));
  sqliteInit(raw);
  const db = new Kysely<Schema>({ dialect: new SqliteDialect({ database: raw }) });
  await sql`CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL UNIQUE, created_at integer NOT NULL)`.execute(db);
  await sql`CREATE TABLE watch_areas (id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id), name text NOT NULL, lat real NOT NULL, lon real NOT NULL, radius_km real NOT NULL, min_magnitude real NOT NULL)`.execute(db);
  await sql`CREATE INDEX watch_areas_user_id ON watch_areas(user_id)`.execute(db);
  await sql`CREATE TABLE quakes (id text PRIMARY KEY, mag real NOT NULL, place text NOT NULL, time integer NOT NULL, lat real NOT NULL, lon real NOT NULL)`.execute(db);
  await sql`CREATE INDEX quakes_time ON quakes(time)`.execute(db);
  await sql`CREATE INDEX quakes_mag ON quakes(mag)`.execute(db);
  await sql`CREATE TABLE alerts (id text PRIMARY KEY, area_id text NOT NULL REFERENCES watch_areas(id), quake_id text NOT NULL REFERENCES quakes(id), sent_at integer NOT NULL)`.execute(db);
  await db.destroy();
}

export async function openSqlite(cand: string): Promise<DataLayer> {
  const raw = new Database(sqlitePath(cand));
  sqliteInit(raw);
  const db = new Kysely<Schema>({ dialect: new SqliteDialect({ database: raw }) });
  return {
    ...makeRepos(db, codec),
    transaction: (fn) => db.transaction().execute((trx) => fn(makeRepos(trx, codec))),
    close: () => db.destroy(),
  };
}
