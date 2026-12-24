import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";
import { MongoClient } from "mongodb";
import type { DbType } from "./domain.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(here, "../../../data");
mkdirSync(DATA_DIR, { recursive: true });

export const PG_ADMIN = "postgres://dl:dl@localhost:55432/postgres";
export const MONGO_HOST = process.env.MONGO_HOST ?? "localhost:27017";

export const dbName = (cand: string) => `dl_${cand}`;
export const pgUrl = (cand: string) => `postgres://dl:dl@localhost:55432/${dbName(cand)}`;
export const sqlitePath = (cand: string) => path.join(DATA_DIR, `${cand}.db`);
export const mongoUrl = (cand: string) => `mongodb://${MONGO_HOST}/${dbName(cand)}?replicaSet=rs0`;

/** 24 hex chars. Used as the id format on every DB so ids are strings everywhere (and valid ObjectIds on Mongo). */
export const newId = () => randomBytes(12).toString("hex");

export async function recreatePgDatabase(cand: string) {
  const c = new pg.Client({ connectionString: PG_ADMIN });
  await c.connect();
  await c.query(`DROP DATABASE IF EXISTS ${dbName(cand)} WITH (FORCE)`);
  await c.query(`CREATE DATABASE ${dbName(cand)}`);
  await c.end();
}
export async function dropMongoDatabase(cand: string) {
  const c = new MongoClient(`mongodb://${MONGO_HOST}/?replicaSet=rs0`);
  await c.connect();
  await c.db(dbName(cand)).dropDatabase();
  await c.close();
}
export function sqliteInit(db: { pragma(s: string): unknown }) {
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.pragma("foreign_keys = ON");
}
