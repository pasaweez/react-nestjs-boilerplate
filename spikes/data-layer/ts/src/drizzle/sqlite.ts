import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import Database from "better-sqlite3";
import { rmSync } from "node:fs";
import { DuplicateEmailError, type DataLayer, type Repos } from "../shared/domain.js";
import { newId, sqliteInit, sqlitePath } from "../shared/env.js";

export const users = sqliteTable("users", { id: text("id").primaryKey(), email: text("email").notNull().unique(), createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull() });
export const watchAreas = sqliteTable("watch_areas", {
  id: text("id").primaryKey(), userId: text("user_id").notNull().references(() => users.id), name: text("name").notNull(),
  lat: real("lat").notNull(), lon: real("lon").notNull(), radiusKm: real("radius_km").notNull(), minMagnitude: real("min_magnitude").notNull(),
}, (t) => [index("watch_areas_user_id").on(t.userId)]);
export const quakes = sqliteTable("quakes", {
  id: text("id").primaryKey(), mag: real("mag").notNull(), place: text("place").notNull(), time: integer("time", { mode: "timestamp_ms" }).notNull(),
  lat: real("lat").notNull(), lon: real("lon").notNull(),
}, (t) => [index("quakes_time").on(t.time), index("quakes_mag").on(t.mag)]);

export const alerts = sqliteTable("alerts", { id: text("id").primaryKey(), areaId: text("area_id").notNull().references(() => watchAreas.id), quakeId: text("quake_id").notNull().references(() => quakes.id), sentAt: integer("sent_at", { mode: "timestamp_ms" }).notNull() });

type DB = BetterSQLite3Database<Record<string, never>>;
const isUnique = (e: any) => String((e?.cause?.code ?? e?.code)).startsWith("SQLITE_CONSTRAINT");

function repos(db: DB): Repos {
  return {
    users: {
      async create(email, id) {
        const row = { id: id ?? newId(), email, createdAt: new Date() };
        try { await db.insert(users).values(row); } catch (e) { if (isUnique(e)) throw new DuplicateEmailError(email, { cause: e }); throw e; }
        return row;
      },
      async getById(id) { const [r] = await db.select().from(users).where(eq(users.id, id)); return r ?? null; },
    },
    areas: {
      async create(a) { const id = a.id ?? newId(); await db.insert(watchAreas).values({ ...a, id }); return { ...a, id }; },
      async listByUser(userId, limit = 100) { return db.select().from(watchAreas).where(eq(watchAreas.userId, userId)).limit(limit); },
    },
    alerts: {
      async create(a) { const id = a.id ?? newId(); await db.insert(alerts).values({ ...a, id }); return { ...a, id }; },
      async listByArea(areaId) { return db.select().from(alerts).where(eq(alerts.areaId, areaId)); },
    },
    quakes: {
      async insert(q) { await db.insert(quakes).values(q); },
      async upsert(q) { await db.insert(quakes).values(q).onConflictDoUpdate({ target: quakes.id, set: { mag: q.mag, place: q.place, time: q.time, lat: q.lat, lon: q.lon } }); },
      async listRecent(since, minMag, limit) { return db.select().from(quakes).where(and(gte(quakes.time, since), gte(quakes.mag, minMag))).orderBy(desc(quakes.time)).limit(limit); },
    },
  };
}

export async function setupSqlite(cand: string) {
  for (const s of ["", "-wal", "-shm"]) rmSync(sqlitePath(cand) + s, { force: true });
  const raw = new Database(sqlitePath(cand)); sqliteInit(raw);
  const db = drizzle(raw);
  db.run(sql`CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL UNIQUE, created_at integer NOT NULL)`);
  db.run(sql`CREATE TABLE watch_areas (id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id), name text NOT NULL, lat real NOT NULL, lon real NOT NULL, radius_km real NOT NULL, min_magnitude real NOT NULL)`);
  db.run(sql`CREATE INDEX watch_areas_user_id ON watch_areas(user_id)`);
  db.run(sql`CREATE TABLE quakes (id text PRIMARY KEY, mag real NOT NULL, place text NOT NULL, time integer NOT NULL, lat real NOT NULL, lon real NOT NULL)`);
  db.run(sql`CREATE INDEX quakes_time ON quakes(time)`);
  db.run(sql`CREATE INDEX quakes_mag ON quakes(mag)`);
  db.run(sql`CREATE TABLE alerts (id text PRIMARY KEY, area_id text NOT NULL REFERENCES watch_areas(id), quake_id text NOT NULL REFERENCES quakes(id), sent_at integer NOT NULL)`);
  raw.close();
}

export async function openSqlite(cand: string): Promise<DataLayer> {
  const raw = new Database(sqlitePath(cand)); sqliteInit(raw);
  const db = drizzle(raw);
  return {
    ...repos(db),
    // NATURAL form: db.transaction(async (tx) => ...). The better-sqlite3 driver's transaction() is synchronous and rejects async callbacks
    // (see README finding). Workaround below: explicit BEGIN/COMMIT/ROLLBACK on the single connection.
    async transaction(fn) {
      db.run(sql`BEGIN`);
      try { const r = await fn(repos(db)); db.run(sql`COMMIT`); return r; } catch (e) { db.run(sql`ROLLBACK`); throw e; }
    },
    async close() { raw.close(); },
  };
}
