import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { pgTable, text, timestamp, doublePrecision, index } from "drizzle-orm/pg-core";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import pg from "pg";
import { DuplicateEmailError, type DataLayer, type Repos } from "../shared/domain.js";
import { newId, pgUrl, recreatePgDatabase } from "../shared/env.js";

export const users = pgTable("users", { id: text("id").primaryKey(), email: text("email").notNull().unique(), createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull() });
export const watchAreas = pgTable("watch_areas", {
  id: text("id").primaryKey(), userId: text("user_id").notNull().references(() => users.id), name: text("name").notNull(),
  lat: doublePrecision("lat").notNull(), lon: doublePrecision("lon").notNull(), radiusKm: doublePrecision("radius_km").notNull(), minMagnitude: doublePrecision("min_magnitude").notNull(),
}, (t) => [index("watch_areas_user_id").on(t.userId)]);
export const quakes = pgTable("quakes", {
  id: text("id").primaryKey(), mag: doublePrecision("mag").notNull(), place: text("place").notNull(), time: timestamp("time", { withTimezone: true, mode: "date" }).notNull(),
  lat: doublePrecision("lat").notNull(), lon: doublePrecision("lon").notNull(),
}, (t) => [index("quakes_time").on(t.time), index("quakes_mag").on(t.mag)]);

export const alerts = pgTable("alerts", { id: text("id").primaryKey(), areaId: text("area_id").notNull().references(() => watchAreas.id), quakeId: text("quake_id").notNull().references(() => quakes.id), sentAt: timestamp("sent_at", { withTimezone: true, mode: "date" }).notNull() });

type DB = NodePgDatabase<Record<string, never>>;
const isUnique = (e: any) => (e?.cause?.code ?? e?.code) === "23505";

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

export async function setupPg(cand: string) {
  await recreatePgDatabase(cand);
  const pool = new pg.Pool({ connectionString: pgUrl(cand), max: 2 });
  const db = drizzle(pool);
  // drizzle-kit push is the schema tool; for the spike we run the equivalent DDL (kept in step with the table defs above)
  await db.execute(sql`CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL UNIQUE, created_at timestamptz NOT NULL)`);
  await db.execute(sql`CREATE TABLE watch_areas (id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id), name text NOT NULL, lat double precision NOT NULL, lon double precision NOT NULL, radius_km double precision NOT NULL, min_magnitude double precision NOT NULL)`);
  await db.execute(sql`CREATE INDEX watch_areas_user_id ON watch_areas(user_id)`);
  await db.execute(sql`CREATE TABLE quakes (id text PRIMARY KEY, mag double precision NOT NULL, place text NOT NULL, time timestamptz NOT NULL, lat double precision NOT NULL, lon double precision NOT NULL)`);
  await db.execute(sql`CREATE INDEX quakes_time ON quakes(time)`);
  await db.execute(sql`CREATE INDEX quakes_mag ON quakes(mag)`);
  await db.execute(sql`CREATE TABLE alerts (id text PRIMARY KEY, area_id text NOT NULL REFERENCES watch_areas(id), quake_id text NOT NULL REFERENCES quakes(id), sent_at timestamptz NOT NULL)`);
  await pool.end();
}

export async function openPg(cand: string, opts?: { pool?: number }): Promise<DataLayer> {
  const pool = new pg.Pool({ connectionString: pgUrl(cand), ...(opts?.pool ? { max: opts.pool } : {}) });
  const db = drizzle(pool);
  return {
    ...repos(db),
    transaction: (fn) => db.transaction((tx) => fn(repos(tx as unknown as DB))),
    close: () => pool.end(),
  };
}
