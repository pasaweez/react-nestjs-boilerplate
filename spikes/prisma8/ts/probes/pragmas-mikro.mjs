import { loadCandidate } from "../dist/candidates.js";
import { MikroORM } from "@mikro-orm/core"; import { SqliteDriver } from "@mikro-orm/sqlite";
const orm = await MikroORM.init({ driver: SqliteDriver, dbName: "../data/mikroorm.db", entities: [], discovery: { warnWhenNoEntities: false }, allowGlobalContext: true });
const c = orm.em.getConnection();
for (const p of ["journal_mode","synchronous","foreign_keys"]) console.log("mikroorm", p, JSON.stringify(await c.execute(`pragma ${p}`)));
await orm.close();
