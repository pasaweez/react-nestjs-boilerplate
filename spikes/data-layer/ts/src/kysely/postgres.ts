import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import type { DataLayer } from "../shared/domain.js";
import { pgUrl, recreatePgDatabase } from "../shared/env.js";
import { makeRepos, type Codec, type Schema } from "./common.js";

const codec: Codec = { toTs: (d) => d, isUnique: (e) => (e as { code?: string })?.code === "23505" };

export async function setupPg(cand: string) {
  await recreatePgDatabase(cand);
  const db = new Kysely<Schema>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: pgUrl(cand), max: 2 }) }) });
  await sql`CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL UNIQUE, created_at timestamptz NOT NULL)`.execute(db);
  await sql`CREATE TABLE watch_areas (id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id), name text NOT NULL, lat double precision NOT NULL, lon double precision NOT NULL, radius_km double precision NOT NULL, min_magnitude double precision NOT NULL)`.execute(db);
  await sql`CREATE INDEX watch_areas_user_id ON watch_areas(user_id)`.execute(db);
  await sql`CREATE TABLE quakes (id text PRIMARY KEY, mag double precision NOT NULL, place text NOT NULL, time timestamptz NOT NULL, lat double precision NOT NULL, lon double precision NOT NULL)`.execute(db);
  await sql`CREATE INDEX quakes_time ON quakes(time)`.execute(db);
  await sql`CREATE INDEX quakes_mag ON quakes(mag)`.execute(db);
  await sql`CREATE TABLE alerts (id text PRIMARY KEY, area_id text NOT NULL REFERENCES watch_areas(id), quake_id text NOT NULL REFERENCES quakes(id), sent_at timestamptz NOT NULL)`.execute(db);
  await db.destroy();
}

export async function openPg(cand: string, opts?: { pool?: number }): Promise<DataLayer> {
  const db = new Kysely<Schema>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: pgUrl(cand), ...(opts?.pool ? { max: opts.pool } : {}) }) }) });
  return {
    ...makeRepos(db, codec),
    transaction: (fn) => db.transaction().execute((trx) => fn(makeRepos(trx, codec))),
    close: () => db.destroy(),
  };
}
