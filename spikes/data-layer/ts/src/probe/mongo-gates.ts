// Mongo gates, tested not quoted: (a) relation load (populate/include) on Mongo, (b) transaction on a STANDALONE mongod (no replica set).
// Prereq: a standalone mongod on :27018 (docker run -d --name dl-mongo-standalone -p 27018:27017 mongo:7)
import { MikroORM, wrap } from "@mikro-orm/core";
import { MongoDriver } from "@mikro-orm/mongodb";
import { MongoClient } from "mongodb";
import { mongoEntities, WatchArea as MWatchArea } from "../mikroorm/entities.mongo.js";
import { mongoUrl } from "../shared/env.js";
import { PrismaClient } from "../prisma/generated/mongodb/client.js";
import { typeorm } from "../typeorm/index.js";
import { DataSource } from "typeorm";
import { mongoSchemas } from "../typeorm/mongo.js";
import { dataset, loadMeta } from "../bench/data.js";

const ds = dataset(loadMeta().t0);
const uid = ds.heavyIds[0]!;
const log = (k: string, v: unknown) => console.log(`${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`);

// (a1) MikroORM populate
{
  const orm = await MikroORM.init({ driver: MongoDriver, clientUrl: mongoUrl("mikroorm"), entities: mongoEntities, allowGlobalContext: true } as never);
  const areas = await orm.em.fork().find(MWatchArea, { user: uid } as never, { populate: ["user"] as never, limit: 2 });
  log("mikroorm mongo populate user", { n: areas.length, userEmail: (areas[0] as { user: { email: string } }).user.email, initialized: wrap(areas[0]!.user).isInitialized() });
  await orm.close();
}
// (a2) Prisma include
{
  const p = new PrismaClient({ datasourceUrl: mongoUrl("prisma") } as never) as any;
  const areas = await p.watchArea.findMany({ where: { userId: uid }, include: { user: true }, take: 2 });
  log("prisma mongo include user", { n: areas.length, userEmail: areas[0].user.email });
  await p.$disconnect();
}
// (a3) TypeORM relation on Mongo: the SQL-style relation declaration
{
  const { EntitySchema } = await import("typeorm");
  try {
    const S = new EntitySchema<any>({ name: "WatchArea", tableName: "watch_areas", columns: { _id: { type: "ObjectId" as never, objectId: true, primary: true }, userId: { type: "ObjectId" as never } } as never, relations: { user: { type: "many-to-one", target: "User" } } as never });
    const d = new DataSource({ type: "mongodb", url: mongoUrl("typeorm"), entities: [...mongoSchemas.filter((s) => s.options.name !== "WatchArea"), S] } as never);
    await d.initialize();
    const rows = await d.mongoManager.getMongoRepository("WatchArea").find({ relations: { user: true }, take: 1 } as never);
    log("typeorm mongo relations:{user:true}", { n: rows.length, userLoaded: !!(rows[0] as any)?.user });
    await d.destroy();
  } catch (e) { log("typeorm mongo relation FAILED", `${(e as Error).name}: ${(e as Error).message.slice(0, 200)}`); }
}
// (b) transactions on a standalone mongod
{
  const c = new MongoClient("mongodb://localhost:27018/?directConnection=true&retryWrites=false");
  await c.connect();
  try {
    await c.withSession((s) => s.withTransaction(async () => { await c.db("t").collection("t").insertOne({ a: 1 }, { session: s }); }));
    log("standalone mongod transaction", "OK");
  } catch (e) { log("standalone mongod transaction FAILED", `${(e as Error).name}: ${(e as Error).message}`); }
  await c.close();
}
process.exit(0);
