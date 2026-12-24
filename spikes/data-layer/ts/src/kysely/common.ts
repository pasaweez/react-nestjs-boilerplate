// Kysely repositories, shared by the Postgres and SQLite adapters.
import type { ColumnType, Kysely, Transaction } from "kysely";
import type { Repos, Quake } from "../shared/domain.js";
import { DuplicateEmailError } from "../shared/domain.js";
import { newId } from "../shared/env.js";

type Ts = ColumnType<Date | number, Date | number, Date | number>;
export interface Schema {
  users: { id: string; email: string; created_at: Ts };
  watch_areas: { id: string; user_id: string; name: string; lat: number; lon: number; radius_km: number; min_magnitude: number };
  alerts: { id: string; area_id: string; quake_id: string; sent_at: Ts };
  quakes: { id: string; mag: number; place: string; time: Ts; lat: number; lon: number };
}
export interface Codec { toTs(d: Date): Date | number; isUnique(e: unknown): boolean }

export function makeRepos(db: Kysely<Schema> | Transaction<Schema>, c: Codec): Repos {
  const q2row = (q: Quake) => ({ id: q.id, mag: q.mag, place: q.place, time: c.toTs(q.time), lat: q.lat, lon: q.lon });
  return {
    users: {
      async create(email, id) {
        const now = new Date();
        const row = { id: id ?? newId(), email, created_at: c.toTs(now) };
        try { await db.insertInto("users").values(row).execute(); } catch (e) {
          if (c.isUnique(e)) throw new DuplicateEmailError(email, { cause: e });
          throw e;
        }
        return { id: row.id, email, createdAt: now };
      },
      async getById(id) {
        const r = await db.selectFrom("users").selectAll().where("id", "=", id).executeTakeFirst();
        return r ? { id: r.id, email: r.email, createdAt: new Date(r.created_at) } : null;
      },
    },
    areas: {
      async create(a) {
        const id = a.id ?? newId();
        await db.insertInto("watch_areas").values({ id, user_id: a.userId, name: a.name, lat: a.lat, lon: a.lon, radius_km: a.radiusKm, min_magnitude: a.minMagnitude }).execute();
        return { ...a, id };
      },
      async listByUser(userId, limit = 100) {
        const rows = await db.selectFrom("watch_areas").selectAll().where("user_id", "=", userId).limit(limit).execute();
        return rows.map((r) => ({ id: r.id, userId: r.user_id, name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radius_km, minMagnitude: r.min_magnitude }));
      },
    },
    alerts: {
      async create(a) { const id = a.id ?? newId(); await db.insertInto("alerts").values({ id, area_id: a.areaId, quake_id: a.quakeId, sent_at: c.toTs(a.sentAt) }).execute(); return { ...a, id }; },
      async listByArea(areaId) {
        const rows = await db.selectFrom("alerts").selectAll().where("area_id", "=", areaId).execute();
        return rows.map((r) => ({ id: r.id, areaId: r.area_id, quakeId: r.quake_id, sentAt: new Date(r.sent_at) }));
      },
    },
    quakes: {
      async insert(q) { await db.insertInto("quakes").values(q2row(q)).execute(); },
      async upsert(q) {
        const row = q2row(q);
        await db.insertInto("quakes").values(row)
          .onConflict((oc) => oc.column("id").doUpdateSet({ mag: row.mag, place: row.place, time: row.time, lat: row.lat, lon: row.lon })).execute();
      },
      async listRecent(since, minMag, limit) {
        const rows = await db.selectFrom("quakes").selectAll()
          .where("time", ">=", c.toTs(since)).where("mag", ">=", minMag).orderBy("time", "desc").limit(limit).execute();
        return rows.map((r) => ({ id: r.id, mag: r.mag, place: r.place, time: new Date(r.time), lat: r.lat, lon: r.lon }));
      },
    },
  };
}
