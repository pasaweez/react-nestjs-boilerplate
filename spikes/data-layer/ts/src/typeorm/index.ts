import { DataSource } from "typeorm";
import { rmSync } from "node:fs";
import type { Candidate, DbType } from "../shared/domain.js";
import { dropMongoDatabase, mongoUrl, pgUrl, recreatePgDatabase, sqlitePath } from "../shared/env.js";
import { setupMongo } from "../mongo/raw-mongo.js";
import { sqlSchemas } from "./entities.sql.js";
import { makeSqlLayer } from "./common.sql.js";
import { makeMongoLayer, mongoSchemas } from "./mongo.js";

const N = "typeorm";
function ds(db: DbType, pool?: number, sync = false) {
  if (db === "postgres") return new DataSource({ type: "postgres", url: pgUrl(N), entities: sqlSchemas(db), synchronize: sync, ...(pool ? { extra: { max: pool } } : {}) });
  if (db === "sqlite") return new DataSource({ type: "better-sqlite3", database: sqlitePath(N), entities: sqlSchemas(db), synchronize: sync, enableWAL: true });
  return new DataSource({ type: "mongodb", url: mongoUrl(N), entities: mongoSchemas, synchronize: sync, ...(pool ? { maxPoolSize: pool } : {}) } as never);
}

export const typeorm: Candidate = {
  name: N,
  supports: ["postgres", "sqlite", "mongodb"],
  async setup(db) {
    if (db === "postgres") await recreatePgDatabase(N);
    else if (db === "sqlite") for (const s of ["", "-wal", "-shm"]) rmSync(sqlitePath(N) + s, { force: true });
    else {
      // FINDING: synchronize:true on mongodb fails with TypeMismatch "sparse: null" (typeorm 1.1.4 + mongodb 7.10.1), so the
      // collections and indexes are created with the raw driver (see README).
      await setupMongo(N); return;
    }
    const d = ds(db, undefined, true); await d.initialize(); await d.destroy();
  },
  async open(db, o) {
    const d = ds(db, o?.pool); await d.initialize();
    return db === "mongodb" ? makeMongoLayer(d) : makeSqlLayer(d);
  },
};
