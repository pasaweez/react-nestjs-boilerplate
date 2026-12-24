// Official `mongodb` driver adapter. Shared by the Kysely and Drizzle two-adapter candidates (counted once).
import { MongoClient, ObjectId, MongoServerError, type ClientSession, type Db } from "mongodb";
import { DuplicateEmailError, type DataLayer, type Repos, type Quake } from "../shared/domain.js";
import { dbName, dropMongoDatabase, mongoUrl, newId } from "../shared/env.js";

const oid = (s: string) => new ObjectId(s);

function repos(db: Db, session?: ClientSession): Repos {
  const o = session ? { session } : {};
  const users = db.collection<{ _id: ObjectId; email: string; createdAt: Date }>("users");
  const areas = db.collection<any>("watch_areas");
  const quakes = db.collection<{ _id: string; mag: number; place: string; time: Date; lat: number; lon: number }>("quakes");
  const alertsC = db.collection<{ _id: ObjectId; areaId: ObjectId; quakeId: string; sentAt: Date }>("alerts");
  const qdoc = (q: Quake) => ({ mag: q.mag, place: q.place, time: q.time, lat: q.lat, lon: q.lon });
  return {
    users: {
      async create(email, id) {
        const doc = { _id: oid(id ?? newId()), email, createdAt: new Date() };
        try { await users.insertOne(doc, o); } catch (e) {
          if (e instanceof MongoServerError && e.code === 11000) throw new DuplicateEmailError(email, { cause: e });
          throw e;
        }
        return { id: doc._id.toHexString(), email, createdAt: doc.createdAt };
      },
      async getById(id) {
        const d = await users.findOne({ _id: oid(id) }, o);
        return d ? { id: d._id.toHexString(), email: d.email, createdAt: d.createdAt } : null;
      },
    },
    areas: {
      async create(a) {
        const _id = oid(a.id ?? newId());
        await areas.insertOne({ _id, userId: oid(a.userId), name: a.name, lat: a.lat, lon: a.lon, radiusKm: a.radiusKm, minMagnitude: a.minMagnitude }, o);
        return { ...a, id: _id.toHexString() };
      },
      async listByUser(userId, limit = 100) {
        const rows = await areas.find({ userId: oid(userId) }, o).limit(limit).toArray();
        return rows.map((r) => ({ id: r._id.toHexString(), userId: r.userId.toHexString(), name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radiusKm, minMagnitude: r.minMagnitude }));
      },
    },
    alerts: {
      async create(a) { const _id = oid(a.id ?? newId()); await alertsC.insertOne({ _id, areaId: oid(a.areaId), quakeId: a.quakeId, sentAt: a.sentAt }, o); return { ...a, id: _id.toHexString() }; },
      async listByArea(areaId) {
        const rows = await alertsC.find({ areaId: oid(areaId) }, o).toArray();
        return rows.map((r) => ({ id: r._id.toHexString(), areaId: r.areaId.toHexString(), quakeId: r.quakeId, sentAt: r.sentAt }));
      },
    },
    quakes: {
      async insert(q) { await quakes.insertOne({ _id: q.id, ...qdoc(q) }, o); },
      async upsert(q) { await quakes.updateOne({ _id: q.id }, { $set: qdoc(q) }, { upsert: true, ...o }); },
      async listRecent(since, minMag, limit) {
        const rows = await quakes.find({ time: { $gte: since }, mag: { $gte: minMag } }, o).sort({ time: -1 }).limit(limit).toArray();
        return rows.map((r) => ({ id: r._id, mag: r.mag, place: r.place, time: r.time, lat: r.lat, lon: r.lon }));
      },
    },
  };
}

export async function setupMongo(cand: string) {
  await dropMongoDatabase(cand);
  const c = new MongoClient(mongoUrl(cand));
  await c.connect();
  const db = c.db(dbName(cand));
  // collections must exist before use inside a transaction (MongoDB 7)
  for (const n of ["users", "watch_areas", "quakes", "alerts"]) await db.createCollection(n);
  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db.collection("watch_areas").createIndex({ userId: 1 });
  await db.collection("alerts").createIndex({ areaId: 1 });
  await db.collection("quakes").createIndex({ time: -1 });
  await db.collection("quakes").createIndex({ mag: 1 });
  await c.close();
}

export async function openMongo(cand: string, opts?: { pool?: number }): Promise<DataLayer> {
  const client = new MongoClient(mongoUrl(cand), opts?.pool ? { maxPoolSize: opts.pool } : {});
  await client.connect();
  const db = client.db(dbName(cand));
  return {
    ...repos(db),
    async transaction(fn) {
      return client.withSession((s) => s.withTransaction(() => fn(repos(db, s))) as Promise<any>);
    },
    close: () => client.close(),
  };
}
