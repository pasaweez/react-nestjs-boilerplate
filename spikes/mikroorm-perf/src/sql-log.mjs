// Print the SQL each variant sends for the 6 ops (throwaway copy of the DB). Usage: node src/sql-log.mjs
import { copyFileSync } from "node:fs"; import path from "node:path";
import { MikroORM } from "@mikro-orm/core"; import { SqliteDriver } from "@mikro-orm/sqlite";
import { DATA } from "./data.mjs"; import { sqlEntities, User, WatchArea, Quake } from "./entities.mjs";
const f = path.join(DATA, "sql-log.db"); copyFileSync(path.join(DATA, "seed.db"), f);
const lines = [];
const orm = await MikroORM.init({ driver: SqliteDriver, dbName: f, entities: sqlEntities, allowGlobalContext: true, debug: ["query"], logger: (m) => lines.push(m), discovery: { warnWhenNoEntities: false } });
const em = () => orm.em.fork();
const mark = (t) => lines.push("---- " + t);
mark("find Quake (default)"); await em().find(Quake, { time: { $gte: new Date(Date.now() - 864e5) }, mag: { $gte: 2.5 } }, { orderBy: { time: "desc" }, limit: 200 });
mark("findOne User"); await em().findOne(User, { id: "x" });
mark("find WatchArea"); await em().find(WatchArea, { user: "x" }, { limit: 20 });
mark("fields"); await em().find(Quake, { mag: { $gte: 9 } }, { fields: ["id", "mag"], limit: 1 });
mark("em.insert"); await em().insert(Quake, { id: "q-ins", mag: 1, place: "p", time: new Date(), lat: 1, lon: 1 });
mark("em.upsert"); await em().upsert(Quake, { id: "q-ins", mag: 2, place: "p", time: new Date(), lat: 1, lon: 1 });
mark("persist+flush"); { const e = em(); await e.persist(e.create(Quake, { id: "q-pf", mag: 1, place: "p", time: new Date(), lat: 1, lon: 1 })).flush(); }
mark("qb select"); await orm.em.createQueryBuilder(Quake).select("*").where({ mag: { $gte: 9 } }).limit(1).execute("all");
console.log(lines.map((l) => l.replace(/\x1b\[[0-9;]*m/g, "")).join("\n"));
await orm.close(); process.exit(0);
