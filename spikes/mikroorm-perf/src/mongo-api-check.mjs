// Which of the faster-path APIs exist on the MongoDB driver's EntityManager? No server needed (connect:false). Output -> results/mongo-api-check.json
import { writeFileSync } from "node:fs"; import path from "node:path";
import { MikroORM, EntitySchema } from "@mikro-orm/core"; import { MongoDriver } from "@mikro-orm/mongodb"; import { ROOT } from "./data.mjs";
const Q = class {}; const S = new EntitySchema({ class: Q, collection: "quakes", properties: { _id: { type: "ObjectId", primary: true }, mag: { type: "number" } } });
const orm = await MikroORM.init({ driver: MongoDriver, clientUrl: "mongodb://localhost:27017/x", dbName: "x", entities: [S], connect: false, discovery: { warnWhenNoEntities: false } });
const em = orm.em; const has = (k) => typeof em[k] === "function";
const out = {
  emClass: em.constructor.name,
  "em.find / em.findOne (default path)": has("find") && has("findOne"),
  "em.insert (native insert, no unit of work)": has("insert"),
  "em.upsert": has("upsert"),
  "em.getKysely": has("getKysely"),
  "em.createQueryBuilder / em.qb": has("createQueryBuilder") || has("qb"),
  "em.getCollection (native mongodb Collection)": has("getCollection"),
  "em.aggregate": has("aggregate"),
  "em.execute (raw SQL)": has("execute"),
};
console.log(out); writeFileSync(path.join(ROOT, "..", "..", "..", "results", "mikroorm-perf-mongo-api-check.json"), JSON.stringify(out, null, 1));
process.exit(0);
