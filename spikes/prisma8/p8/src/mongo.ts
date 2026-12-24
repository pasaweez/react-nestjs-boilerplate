// Prisma 8 rc, MongoDB service. db.orm.<collection> roots, no db.transaction (see docs: "Mongo package transactions").
import mongo from "@prisma/orm-mongo/runtime";
import { contractFromJson } from "@prisma/orm-mongo/static";
import type { Contract } from "./contracts/mongo/contract.js";
import contractJson from "./contracts/mongo/contract.json" with { type: "json" };
import { MongoAndExpr, MongoFieldFilter } from "@prisma/orm-mongo/query-ast/execution";
import { Double, MongoClient, ObjectId } from "mongodb";
import { DuplicateEmailError, type DataLayer, type Repos } from "../../ts/dist/shared/domain.js";
import { newId } from "../../ts/dist/shared/env.js";

export const contract = contractFromJson<Contract>(contractJson);
export const openMongo = (url: string) => mongo({ contract, url });
/** Same client, but built on a driver MongoClient we also hold, so the workaround below can open a session. Mongo has no db.transaction in Prisma 8 rc. */
export function openMongoWithDriver(url: string) {
  const mc = new MongoClient(url);
  const name = new URL(url).pathname.slice(1);
  return { db: mongo({ contract, mongoClient: mc, dbName: name }), mc, dbName: name };
}
type Client = ReturnType<typeof openMongo>;

export const UNIQUE_LOG: unknown[] = [];
function isUnique(e: unknown) { UNIQUE_LOG.push(e); return (e as { code?: number })?.code === 11000; } // raw MongoServerError from the driver, not wrapped by Prisma

export function repos(db: Client): Repos {
  return {
    users: {
      async create(email, id) {
        const data = { id: id ?? newId(), email, createdAt: new Date() };
        try { await db.orm.users.create(data as never); } catch (e) { if (isUnique(e)) throw new DuplicateEmailError(email, { cause: e }); throw e; }
        return data;
      },
      async getById(id) { const r = await db.orm.users.where({ id } as never).first(); return r ? { id: String(r.id), email: r.email, createdAt: r.createdAt } : null; },
    },
    areas: {
      async create(a) { const id = a.id ?? newId(); await db.orm.watch_areas.create({ ...a, id } as never); return { ...a, id }; },
      async listByUser(userId, limit = 100) { const r = await db.orm.watch_areas.where({ userId } as never).limit(limit).all(); return r.map((x) => ({ ...x, id: String(x.id), userId: String(x.userId) })) as never; },
    },
    alerts: {
      async create(a) { const id = a.id ?? newId(); await db.orm.alerts.create({ ...a, id } as never); return { ...a, id }; },
      async listByArea(areaId) { const r = await db.orm.alerts.where({ areaId } as never).all(); return r.map((x) => ({ ...x, id: String(x.id), areaId: String(x.areaId) })) as never; },
    },
    quakes: {
      async insert(q) { await db.orm.quakes.create(q as never); },
      async upsert(q) { const { id, ...rest } = q; await db.orm.quakes.where({ id } as never).upsert({ create: q, update: rest } as never); },
      async listRecent(since, minMag, limit) {
        const f = MongoAndExpr.of([MongoFieldFilter.gte("time", since as never), MongoFieldFilter.gte("mag", minMag)]);
        const r = await db.orm.quakes.where(f as never).orderBy({ time: -1 } as never).limit(limit).all();
        return r as never;
      },
    },
  };
}

export const makeMongoLayer = (c: Client): DataLayer => ({
  ...repos(c),
  transaction: async () => { throw new Error("Prisma 8 Mongo package has no db.transaction"); },
  close: async () => { await c.close(); },
});

/** Workaround layer (NOT the Prisma ORM): transaction = raw driver session writing users and watch_areas collections directly. */
export function makeMongoLayerWithDriverTx(h: ReturnType<typeof openMongoWithDriver>): DataLayer {
  const base = repos(h.db);
  return {
    ...base,
    transaction: (fn) => h.mc.withSession((session) => session.withTransaction(async () => {
      const d = h.mc.db(h.dbName);
      const r: Repos = {
        ...base,
        users: {
          ...base.users,
          async create(email, id) {
            const data = { id: id ?? newId(), email, createdAt: new Date() };
            try { await d.collection("users").insertOne({ _id: new ObjectId(data.id), email, createdAt: data.createdAt }, { session }); }
            catch (e) { if (isUnique(e)) throw new DuplicateEmailError(email, { cause: e }); throw e; }
            return data;
          },
        },
        areas: {
          ...base.areas,
          async create(a) {
            const id = a.id ?? newId();
            await d.collection("watch_areas").insertOne({ _id: new ObjectId(id), userId: new ObjectId(a.userId), name: a.name, lat: new Double(a.lat), lon: new Double(a.lon), radiusKm: new Double(a.radiusKm), minMagnitude: new Double(a.minMagnitude) }, { session }); // validator wants BSON double; driver writes whole JS numbers as int32
            return { ...a, id };
          },
        },
      };
      return fn(r);
    }) as never),
    close: async () => { await h.db.close(); await h.mc.close(); },
  };
}
