// Deepkit ORM candidate. Repositories are one file for both DBs; only openDb() picks the adapter.
import { Database, DatabaseSession, UniqueConstraintFailure } from "@deepkit/orm";
import { SQLiteDatabaseAdapter } from "@deepkit/sqlite";
import { MongoDatabaseAdapter } from "@deepkit/mongo";
import { rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import type { Candidate, DataLayer, DbType, Repos } from "../../ts/src/shared/domain.js";
import { Alert, entities, Quake, User, WatchArea } from "./entities.js";

const tsDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../ts/dist/shared");
const { DuplicateEmailError } = (await import(pathToFileURL(path.join(tsDist, "domain.js")).href)) as typeof import("../../ts/src/shared/domain.js");
const env = (await import(pathToFileURL(path.join(tsDist, "env.js")).href)) as typeof import("../../ts/src/shared/env.js");

const N = "deepkit";
// The query API is the same on both adapters; typed against the SQLite one, Mongo is cast in one place.
type S = DatabaseSession<SQLiteDatabaseAdapter>;

function adapter(db: DbType, pool?: number): SQLiteDatabaseAdapter {
  if (db === "sqlite") return new SQLiteDatabaseAdapter(env.sqlitePath(N));
  const url = pool ? `${env.mongoUrl(N)}&maxPoolSize=${pool}` : env.mongoUrl(N);
  return new MongoDatabaseAdapter(url) as unknown as SQLiteDatabaseAdapter;
}


const asUser = (u: User) => ({ id: u.id, email: u.email, createdAt: u.createdAt });

function repos(db: Database<SQLiteDatabaseAdapter>, s?: S): Repos {
  // In a transaction `s` is the transactional session; otherwise each call uses a short session.
  const run = async <T>(fn: (s: S) => Promise<T>): Promise<T> => (s ? fn(s) : db.session(fn));
  const wrapDup = async (email: string, f: () => Promise<void>) => {
    try { await f(); } catch (e) { if (e instanceof UniqueConstraintFailure) throw new DuplicateEmailError(email, { cause: e }); throw e; }
  };
  return {
    users: {
      async create(email, id) {
        const u = new User(); u.id = id ?? env.newId(); u.email = email;
        await wrapDup(email, () => run(async (x) => { x.add(u); if (!s) await x.commit(); else await x.flush(); }));
        return asUser(u);
      },
      async getById(id) {
        const u = await run((x) => x.query(User).filter({ id }).findOneOrUndefined());
        return u ? asUser(u) : null;
      },
    },
    areas: {
      async create(a) {
        const w = new WatchArea();
        w.id = a.id ?? env.newId();
        Object.assign(w, { name: a.name, lat: a.lat, lon: a.lon, radiusKm: a.radiusKm, minMagnitude: a.minMagnitude });
        await run(async (x) => { w.user = x.getReference(User, a.userId); x.add(w); if (!s) await x.commit(); else await x.flush(); });
        return { ...a, id: w.id };
      },
      async listByUser(userId, limit = 100) {
        const rows = await run((x) => x.query(WatchArea).filter({ user: x.getReference(User, userId) }).limit(limit).find());
        return rows.map((r) => ({ id: r.id, userId: r.user.id, name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radiusKm, minMagnitude: r.minMagnitude }));
      },
    },
    alerts: {
      async create(a) {
        const al = new Alert(); al.id = a.id ?? env.newId(); al.quakeId = a.quakeId; al.sentAt = a.sentAt;
        await run(async (x) => { al.area = x.getReference(WatchArea, a.areaId); x.add(al); if (!s) await x.commit(); else await x.flush(); });
        return { ...a, id: al.id };
      },
      async listByArea(areaId) {
        const rows = await run((x) => x.query(Alert).filter({ area: x.getReference(WatchArea, areaId) }).find());
        return rows.map((r) => ({ id: r.id, areaId: r.area.id, quakeId: r.quakeId, sentAt: r.sentAt }));
      },
    },
    quakes: {
      async insert(q) {
        const e = Object.assign(new Quake(), q);
        await run(async (x) => { x.add(e); if (!s) await x.commit(); else await x.flush(); });
      },
      // No native upsert in Deepkit ORM: find, then patch or insert (not atomic).
      async upsert(q) {
        await run(async (x) => {
          const n = await x.query(Quake).filter({ id: q.id }).patchOne({ mag: q.mag, place: q.place, time: q.time, lat: q.lat, lon: q.lon });
          if (!n.modified && !(await x.query(Quake).filter({ id: q.id }).has())) { x.add(Object.assign(new Quake(), q)); if (!s) await x.commit(); else await x.flush(); }
        });
      },
      async listRecent(since, minMag, limit) {
        const rows = await run((x) => x.query(Quake).filter({ time: { $gte: since }, mag: { $gte: minMag } }).orderBy("time", "desc").limit(limit).find());
        return rows.map((r) => ({ id: r.id, mag: r.mag, place: r.place, time: r.time, lat: r.lat, lon: r.lon }));
      },
    },
  };
}

function layer(db: Database<SQLiteDatabaseAdapter>): DataLayer {
  return {
    ...repos(db),
    // db.transaction() rethrows the rollback error on Mongo ("Transaction ... has been aborted") and hides the
    // original one after a duplicate key, so the transaction is driven by hand.
    transaction: async (fn) => {
      const s = db.createSession(); s.useTransaction();
      try { const r = await fn(repos(db, s)); await s.commit(); return r; }
      catch (e) { try { await s.rollback(); } catch { /* server already aborted it */ } throw e; }
    },
    close: async () => { db.disconnect(); },
  };
}

export const deepkit: Candidate = {
  name: N,
  supports: ["sqlite", "mongodb"],
  async setup(dbt) {
    if (dbt === "sqlite") for (const sfx of ["", "-wal", "-shm"]) rmSync(env.sqlitePath(N) + sfx, { force: true });
    else await env.dropMongoDatabase(N);
    const db = new Database(adapter(dbt), entities);
    await db.migrate();
    db.disconnect();
  },
  async open(dbt, o) {
    const db = new Database(adapter(dbt, o?.pool), entities);
    if (dbt === "sqlite") { const c = await db.adapter.connectionPool.getConnection(); await c.exec("PRAGMA journal_mode = WAL"); c.release(); }
    return layer(db);
  },
};
