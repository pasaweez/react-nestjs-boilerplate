import { MikroORM } from "@mikro-orm/core";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import { SqliteDriver } from "@mikro-orm/sqlite";
import { MongoDriver, ObjectId } from "@mikro-orm/mongodb";
import type { Candidate, DbType } from "../shared/domain.js";
import { dbName, dropMongoDatabase, mongoUrl, pgUrl, recreatePgDatabase, sqlitePath } from "../shared/env.js";
import { rmSync } from "node:fs";
import * as sql from "./entities.sql.js";
import * as mongo from "./entities.mongo.js";
import { makeLayer, type E } from "./common.js";

const N = "mikroorm";

function config(db: DbType, pool?: number) {
  const p = pool ? { pool: { min: Math.min(2, pool), max: pool } } : {};
  if (db === "postgres") return { driver: PostgreSqlDriver, clientUrl: pgUrl(N), entities: sql.sqlEntities, ...p };
  if (db === "sqlite") return { driver: SqliteDriver, dbName: sqlitePath(N), entities: sql.sqlEntities };
  return { driver: MongoDriver, clientUrl: mongoUrl(N), dbName: dbName(N), entities: mongo.mongoEntities, ...(pool ? { driverOptions: { maxPoolSize: pool } } : {}) };
}

async function init(db: DbType, pool?: number) {
  return MikroORM.init({ ...config(db, pool), allowGlobalContext: true, discovery: { warnWhenNoEntities: false } } as never);
}

export const mikroorm: Candidate = {
  name: N,
  supports: ["postgres", "sqlite", "mongodb"],
  async setup(db) {
    if (db === "postgres") await recreatePgDatabase(N);
    else if (db === "sqlite") for (const s of ["", "-wal", "-shm"]) rmSync(sqlitePath(N) + s, { force: true });
    else await dropMongoDatabase(N);
    const orm = await init(db);
    if (db === "sqlite") await orm.em.getConnection().execute("pragma journal_mode = WAL");
    await orm.schema.create();
    await orm.close();
  },
  async open(db, o) {
    const orm = await init(db, o?.pool);
    const E = (db === "mongodb" ? mongo : sql) as unknown as E;
    return makeLayer(orm as never, E, db === "mongodb" ? (hex) => ({ _id: new ObjectId(hex) }) : (hex) => ({ id: hex }));
  },
};
