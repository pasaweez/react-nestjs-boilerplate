// Every variant exposes the same 6 operations and returns the same normalised shapes.
// Each variant owns its own SQLite file (a copy of data/seed.db) and its own better-sqlite3 handle; same pragmas on all.
import { Kysely, SqliteDialect } from "kysely";
import Database from "better-sqlite3";
import { MikroORM } from "@mikro-orm/core";
import { SqliteDriver } from "@mikro-orm/sqlite";
import { sqlEntities, User, WatchArea, Quake } from "./entities.mjs";

const PRAGMAS = ["journal_mode = WAL", "synchronous = NORMAL", "foreign_keys = ON"];
const pragmaInfo = (db) => ({ journal_mode: db.pragma("journal_mode", { simple: true }), synchronous: db.pragma("synchronous", { simple: true }), foreign_keys: db.pragma("foreign_keys", { simple: true }) });

// normalisers (same output for every variant)
const user = (r) => ({ id: r.id, email: r.email, createdAt: new Date(r.createdAt) });
const area = (r) => ({ id: r.id, userId: r.userId, name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radiusKm, minMagnitude: r.minMagnitude });
const quake = (r) => ({ id: r.id, mag: r.mag, place: r.place, time: new Date(r.time), lat: r.lat, lon: r.lon });

async function initOrm(file) {
  const orm = await MikroORM.init({ driver: SqliteDriver, dbName: file, entities: sqlEntities, allowGlobalContext: true, discovery: { warnWhenNoEntities: false } });
  const native = await orm.em.getConnection().getNativeClient();
  for (const p of PRAGMAS) native.pragma(p);
  return { orm, native };
}

// ---------- 1. MikroORM default (copy of data-layer/ts/src/mikroorm/common.ts, SQLite path) ----------
async function moDefault(file, opt = {}) {
  const { orm, native } = await initOrm(file);
  const fork = () => orm.em.fork();
  const read = opt.read ?? {};
  const base = {
    async getById(id) {
      const u = await fork().findOne(User, { id }, read.user);
      return u ? user(u) : null;
    },
    async listAreas(userId, limit) {
      const rows = await fork().find(WatchArea, { user: userId }, { limit, ...read.area });
      return rows.map((r) => area({ ...r, userId: r.user.id }));
    },
    async insertQuake(q) { const em = fork(); await em.persist(em.create(Quake, q)).flush(); },
    async upsertQuake(q) { await fork().upsert(Quake, q); },
    async listRecent(since, minMag, limit) {
      const rows = await fork().find(Quake, { time: { $gte: since }, mag: { $gte: minMag } }, { orderBy: { time: "desc" }, limit, ...read.quake });
      return rows.map(quake);
    },
    async txUserArea(email, uid, aid, fail) {
      await fork().transactional(async (tem) => {
        const u = tem.create(User, { id: uid, email, createdAt: new Date() });
        await tem.persist(u).flush();
        const a = tem.create(WatchArea, { id: aid, user: tem.getReference(User, uid), name: "tx", lat: 1, lon: 1, radiusKm: 5, minMagnitude: 3 });
        await tem.persist(a).flush();
        if (fail) throw new Error("boom");
      });
    },
    close: () => orm.close(),
    pragmas: () => pragmaInfo(native),
    orm,
  };
  return base;
}

// ---------- 2. identity map off for reads (documented: entity-manager.md "Disabling identity map and change set tracking") ----------
const noIdMap = { disableIdentityMap: true };
const moNoIdMap = (file) => moDefault(file, { read: { user: noIdMap, area: noIdMap, quake: noIdMap } });

// same, but no per-call fork: global orm.em (allowed by allowGlobalContext; in a real app this is the RequestContext em)
async function moNoIdMapNoFork(file) {
  const v = await moDefault(file, { read: { user: noIdMap, area: noIdMap, quake: noIdMap } });
  const em = v.orm.em;
  return {
    ...v,
    async getById(id) { const u = await em.findOne(User, { id }, noIdMap); return u ? user(u) : null; },
    async listAreas(userId, limit) { const rows = await em.find(WatchArea, { user: userId }, { limit, ...noIdMap }); return rows.map((r) => area({ ...r, userId: r.user.id })); },
    async listRecent(since, minMag, limit) { const rows = await em.find(Quake, { time: { $gte: since }, mag: { $gte: minMag } }, { orderBy: { time: "desc" }, limit, ...noIdMap }); return rows.map(quake); },
  };
}

// identity map off + partial loading (`fields`) for reads; native em.insert (no unit of work) for writes
async function moFields(file) {
  const v = await moDefault(file);
  const fork = () => v.orm.em.fork();
  const o = (fields) => ({ disableIdentityMap: true, fields });
  return {
    ...v,
    async getById(id) { const u = await fork().findOne(User, { id }, o(["id", "email", "createdAt"])); return u ? user(u) : null; },
    async listAreas(userId, limit) { const rows = await fork().find(WatchArea, { user: userId }, { limit, ...o(["id", "user", "name", "lat", "lon", "radiusKm", "minMagnitude"]) }); return rows.map((r) => area({ ...r, userId: r.user.id })); },
    async listRecent(since, minMag, limit) { const rows = await fork().find(Quake, { time: { $gte: since }, mag: { $gte: minMag } }, { orderBy: { time: "desc" }, limit, ...o(["id", "mag", "place", "time", "lat", "lon"]) }); return rows.map(quake); },
    async insertQuake(q) { await fork().insert(Quake, q); },
    async txUserArea(email, uid, aid, fail) {
      await fork().transactional(async (tem) => {
        await tem.insert(User, { id: uid, email, createdAt: new Date() });
        await tem.insert(WatchArea, { id: aid, user: uid, name: "tx", lat: 1, lon: 1, radiusKm: 5, minMagnitude: 3 });
        if (fail) throw new Error("boom");
      });
    },
  };
}

// ---------- 3. QueryBuilder returning raw rows ----------
async function moQb(file) {
  const v = await moDefault(file);
  const em = v.orm.em;
  const qb = (E, e = em) => e.createQueryBuilder(E);
  return {
    ...v,
    async getById(id) { const r = await qb(User).select("*").where({ id }).execute("get"); return r ? user(r) : null; },
    async listAreas(userId, limit) { const rows = await qb(WatchArea).select("*").where({ user: userId }).limit(limit).execute("all"); return rows.map((r) => area({ ...r, userId: r.user })); },
    async insertQuake(q) { await qb(Quake).insert(q).execute("run"); },
    async upsertQuake(q) { await qb(Quake).insert(q).onConflict("id").merge().execute("run"); },
    async listRecent(since, minMag, limit) { const rows = await qb(Quake).select("*").where({ time: { $gte: since }, mag: { $gte: minMag } }).orderBy({ time: "desc" }).limit(limit).execute("all"); return rows.map(quake); },
    async txUserArea(email, uid, aid, fail) {
      await em.fork().transactional(async (tem) => {
        await qb(User, tem).insert({ id: uid, email, createdAt: new Date() }).execute("run");
        await qb(WatchArea, tem).insert({ id: aid, user: uid, name: "tx", lat: 1, lon: 1, radiusKm: 5, minMagnitude: 3 }).execute("run");
        if (fail) throw new Error("boom");
      });
    },
  };
}

// ---------- 4. em.getKysely(), without / with the MikroORM plugin options ----------
const PLUGIN = { tableNamingStrategy: "entity", columnNamingStrategy: "property", processOnCreateHooks: true, processOnUpdateHooks: true, convertValues: true };

// plain (no options): DB table and column names; dates are epoch ms numbers, written by us
function kyselyOps(getK, txRunner) {
  return {
    async getById(id) { const r = await getK().selectFrom("users").selectAll().where("id", "=", id).executeTakeFirst(); return r ? user({ ...r, createdAt: r.created_at }) : null; },
    async listAreas(uid, limit) { const rows = await getK().selectFrom("watch_areas").selectAll().where("user_id", "=", uid).limit(limit).execute(); return rows.map((r) => area({ id: r.id, userId: r.user_id, name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radius_km, minMagnitude: r.min_magnitude })); },
    async insertQuake(q) { await getK().insertInto("quakes").values({ ...q, time: q.time.getTime() }).execute(); },
    async upsertQuake(q) { const row = { ...q, time: q.time.getTime() }; await getK().insertInto("quakes").values(row).onConflict((oc) => oc.column("id").doUpdateSet({ mag: row.mag, place: row.place, time: row.time, lat: row.lat, lon: row.lon })).execute(); },
    async listRecent(since, minMag, limit) { const rows = await getK().selectFrom("quakes").selectAll().where("time", ">=", since.getTime()).where("mag", ">=", minMag).orderBy("time", "desc").limit(limit).execute(); return rows.map(quake); },
    txUserArea: (email, uid, aid, fail) => txRunner(async (k) => {
      await k.insertInto("users").values({ id: uid, email, created_at: Date.now() }).execute();
      await k.insertInto("watch_areas").values({ id: aid, user_id: uid, name: "tx", lat: 1, lon: 1, radius_km: 5, min_magnitude: 3 }).execute();
      if (fail) throw new Error("boom");
    }),
  };
}

async function moKysely(file, perCall = false) {
  const v = await moDefault(file);
  const em = v.orm.em;
  const cached = em.getKysely();
  const getK = perCall ? () => em.getKysely() : () => cached;
  return { ...v, ...kyselyOps(getK, (fn) => em.fork().transactional((tem) => fn(tem.getKysely()))) };
}

async function moKyselyPlugin(file) {
  const v = await moDefault(file);
  const em = v.orm.em;
  const k = em.getKysely(PLUGIN);
  const ops = {
    async getById(id) { const r = await k.selectFrom("User").selectAll().where("id", "=", id).executeTakeFirst(); return r ? user(r) : null; },
    async listAreas(uid, limit) { const rows = await k.selectFrom("WatchArea").selectAll().where("user", "=", uid).limit(limit).execute(); return rows.map((r) => area({ ...r, userId: r.user })); },
    async insertQuake(q) { await k.insertInto("Quake").values(q).execute(); },
    async upsertQuake(q) { await k.insertInto("Quake").values(q).onConflict((oc) => oc.column("id").doUpdateSet({ mag: q.mag, place: q.place, time: q.time, lat: q.lat, lon: q.lon })).execute(); },
    async listRecent(since, minMag, limit) { const rows = await k.selectFrom("Quake").selectAll().where("time", ">=", since).where("mag", ">=", minMag).orderBy("time", "desc").limit(limit).execute(); return rows.map(quake); },
    async txUserArea(email, uid, aid, fail) {
      await em.fork().transactional(async (tem) => {
        const tk = tem.getKysely(PLUGIN);
        await tk.insertInto("User").values({ id: uid, email, createdAt: new Date() }).execute();
        await tk.insertInto("WatchArea").values({ id: aid, user: uid, name: "tx", lat: 1, lon: 1, radiusKm: 5, minMagnitude: 3 }).execute();
        if (fail) throw new Error("boom");
      });
    },
  };
  return { ...v, ...ops };
}

// ---------- 5. plain Kysely baseline (same queries as data-layer/ts/src/kysely) ----------
async function plainKysely(file) {
  const raw = new Database(file);
  for (const p of PRAGMAS) raw.pragma(p);
  const db = new Kysely({ dialect: new SqliteDialect({ database: raw }) });
  return {
    ...kyselyOps(() => db, (fn) => db.transaction().execute((trx) => fn(trx))),
    close: () => db.destroy(),
    pragmas: () => pragmaInfo(raw),
  };
}

export const VARIANTS = {
  "mo-default": moDefault,
  "mo-noidmap": moNoIdMap,
  "mo-noidmap-nofork": moNoIdMapNoFork,
  "mo-fields-native": moFields,
  "mo-qb": moQb,
  "mo-kysely": (f) => moKysely(f, false),
  "mo-kysely-percall": (f) => moKysely(f, true),
  "mo-kysely-plugin": moKyselyPlugin,
  "kysely": plainKysely,
};
