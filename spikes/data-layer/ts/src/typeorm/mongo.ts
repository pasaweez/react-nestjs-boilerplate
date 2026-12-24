// TypeORM on MongoDB. Entities, repositories and error mapping all differ from the SQL path.
import { DataSource, EntitySchema, MongoEntityManager } from "typeorm";
import { ObjectId, type ClientSession, type MongoClient } from "mongodb";
import { DuplicateEmailError, type DataLayer, type Repos } from "../shared/domain.js";
import { newId } from "../shared/env.js";

interface UserDoc { _id: ObjectId; email: string; createdAt: Date }
interface AreaDoc { _id: ObjectId; userId: ObjectId; name: string; lat: number; lon: number; radiusKm: number; minMagnitude: number }
interface AlertDoc { _id: ObjectId; areaId: ObjectId; quakeId: string; sentAt: Date }
interface QuakeDoc { _id: string; mag: number; place: string; time: Date; lat: number; lon: number }
const oidCol = { type: ObjectId as never, objectId: true, primary: true } as const;

export const mongoSchemas = [
  new EntitySchema<UserDoc>({ name: "User", tableName: "users", columns: { _id: oidCol, email: { type: String, unique: true }, createdAt: { type: Date } } as never, indices: [{ columns: ["email"], unique: true }] }),
  new EntitySchema<AreaDoc>({ name: "WatchArea", tableName: "watch_areas", columns: { _id: oidCol, userId: { type: ObjectId as never }, name: { type: String }, lat: { type: Number }, lon: { type: Number }, radiusKm: { type: Number }, minMagnitude: { type: Number } } as never, indices: [{ columns: ["userId"] }] }),
  new EntitySchema<AlertDoc>({ name: "Alert", tableName: "alerts", columns: { _id: oidCol, areaId: { type: ObjectId as never }, quakeId: { type: String }, sentAt: { type: Date } } as never }),
  new EntitySchema<QuakeDoc>({ name: "Quake", tableName: "quakes", columns: { _id: { type: String, primary: true }, mag: { type: Number }, place: { type: String }, time: { type: Date }, lat: { type: Number }, lon: { type: Number } } as never, indices: [{ columns: ["time"] }, { columns: ["mag"] }] }),
];

function repos(m: MongoEntityManager, session?: ClientSession): Repos {
  // cast: typeorm ships its own mongodb typings, not assignable to the mongodb 7 driver types
  const o = (session ? { session } : undefined) as never;
  const U = m.getMongoRepository<UserDoc>("User"), A = m.getMongoRepository<AreaDoc>("WatchArea"), Q = m.getMongoRepository<QuakeDoc>("Quake"), L = m.getMongoRepository<AlertDoc>("Alert");
  const qdoc = (q: { mag: number; place: string; time: Date; lat: number; lon: number }) => ({ mag: q.mag, place: q.place, time: q.time, lat: q.lat, lon: q.lon });
  return {
    users: {
      async create(email, id) {
        const doc = { _id: new ObjectId(id ?? newId()), email, createdAt: new Date() };
        try { await U.insertOne(doc, o); } catch (e) {
          if ((e as { code?: number }).code === 11000) throw new DuplicateEmailError(email, { cause: e });
          throw e;
        }
        return { id: doc._id.toHexString(), email, createdAt: doc.createdAt };
      },
      async getById(id) { const d = await U.findOneBy({ _id: new ObjectId(id) } as never); return d ? { id: d._id.toHexString(), email: d.email, createdAt: d.createdAt } : null; },
    },
    areas: {
      async create(a) { const _id = new ObjectId(a.id ?? newId()); await A.insertOne({ _id, userId: new ObjectId(a.userId), name: a.name, lat: a.lat, lon: a.lon, radiusKm: a.radiusKm, minMagnitude: a.minMagnitude }, o); return { ...a, id: _id.toHexString() }; },
      async listByUser(userId, limit = 100) {
        const rows = await A.find({ where: { userId: new ObjectId(userId) } as never, take: limit });
        return rows.map((r) => ({ id: r._id.toHexString(), userId: r.userId.toHexString(), name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radiusKm, minMagnitude: r.minMagnitude }));
      },
    },
    alerts: {
      async create(a) { const _id = new ObjectId(a.id ?? newId()); await L.insertOne({ _id, areaId: new ObjectId(a.areaId), quakeId: a.quakeId, sentAt: a.sentAt }, o); return { ...a, id: _id.toHexString() }; },
      async listByArea(areaId) {
        const rows = await L.find({ where: { areaId: new ObjectId(areaId) } as never });
        return rows.map((r) => ({ id: r._id.toHexString(), areaId: r.areaId.toHexString(), quakeId: r.quakeId, sentAt: r.sentAt }));
      },
    },
    quakes: {
      async insert(q) { await Q.insertOne({ _id: q.id, ...qdoc(q) }, o); },
      async upsert(q) { await Q.updateOne({ _id: q.id } as never, { $set: qdoc(q) }, { upsert: true, ...(o as object | undefined) }); },
      async listRecent(since, minMag, limit) {
        const rows = await Q.find({ where: { time: { $gte: since }, mag: { $gte: minMag } } as never, order: { time: "DESC" } as never, take: limit });
        return rows.map((r) => ({ id: r._id, mag: r.mag, place: r.place, time: r.time, lat: r.lat, lon: r.lon }));
      },
    },
  };
}

export const makeMongoLayer = (ds: DataSource): DataLayer => ({
  ...repos(ds.mongoManager),
  // FINDING: ds.transaction()/manager.transaction() on mongodb runs fn but does NOT roll back (no error either, see probe-mongo-tx.ts).
  // Escape hatch: take the underlying MongoClient, open a session ourselves and pass { session } to every repository call.
  transaction: (fn) => {
    const client = (ds.driver as unknown as { queryRunner: { databaseConnection: MongoClient } }).queryRunner.databaseConnection;
    return client.withSession((s) => s.withTransaction(() => fn(repos(ds.mongoManager, s))) as Promise<never>);
  },
  close: () => ds.destroy(),
});
