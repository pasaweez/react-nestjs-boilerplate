// Which parameter value/type does MikroORM bind for a Date, and is the query plan the same as Kysely's? Usage: node src/plan-check.mjs
import path from "node:path"; import Database from "better-sqlite3";
import { MikroORM } from "@mikro-orm/core"; import { SqliteDriver } from "@mikro-orm/sqlite";
import { DATA } from "./data.mjs"; import { sqlEntities, Quake } from "./entities.mjs";
const f = path.join(DATA, "seed.db");
const orm = await MikroORM.init({ driver: SqliteDriver, dbName: f, entities: sqlEntities, allowGlobalContext: true, discovery: { warnWhenNoEntities: false } });
const d = new Date(Date.now() - 864e5);
const qb = orm.em.createQueryBuilder(Quake).select("*").where({ time: { $gte: d }, mag: { $gte: 2.5 } }).orderBy({ time: "desc" }).limit(200);
console.log(qb.getQuery(), qb.getParams().map((p) => [typeof p, p]));
const db = new Database(f, { readonly: true });
console.log(db.prepare("explain query plan " + qb.getQuery()).all(...qb.getParams()));
console.log(db.prepare("explain query plan select * from quakes where time >= ? and mag >= ? order by time desc limit 200").all(d.getTime(), 2.5));
await orm.close(); process.exit(0);
