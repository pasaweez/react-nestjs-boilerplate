import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import type { Candidate, DbType } from "../shared/domain.js";
import { dropMongoDatabase, mongoUrl, pgUrl, recreatePgDatabase, sqlitePath } from "../shared/env.js";
import { PrismaClient as PgClient } from "./generated/postgres/client.js";
import { PrismaClient as SqliteClient } from "./generated/sqlite/client.js";
import { PrismaClient as MongoClient_ } from "./generated/mongodb/client.js";
import { makeLayer } from "./common.js";

const N = "prisma";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Schema push with the right CLI: prisma 7 for SQL, the aliased prisma 6.19 for MongoDB. */
function push(db: DbType, url: string) {
  const env = { ...process.env, DATABASE_URL: url };
  if (db === "mongodb")
    execFileSync("node", ["node_modules/prisma6/build/index.js", "db", "push", "--schema", "prisma/mongodb.prisma", "--skip-generate"], { cwd: root, env, stdio: "pipe" });
  else
    execFileSync("node", ["node_modules/prisma/build/index.js", "db", "push", "--config", `prisma/${db === "postgres" ? "postgres" : "sqlite"}.config.ts`], { cwd: root, env, stdio: "pipe" });
}

export const prisma: Candidate = {
  name: N,
  supports: ["postgres", "sqlite", "mongodb"],
  async setup(db) {
    if (db === "postgres") { await recreatePgDatabase(N); push(db, pgUrl(N)); }
    else if (db === "sqlite") { for (const s of ["", "-wal", "-shm"]) rmSync(sqlitePath(N) + s, { force: true }); push(db, `file:${sqlitePath(N)}`); }
    else { await dropMongoDatabase(N); push(db, mongoUrl(N)); }
  },
  async open(db, o) {
    if (db === "postgres") return makeLayer(new PgClient({ adapter: new PrismaPg({ connectionString: pgUrl(N), ...(o?.pool ? { max: o.pool } : {}) }) }));
    if (db === "sqlite") {
      const c = new SqliteClient({ adapter: new PrismaBetterSqlite3({ url: `file:${sqlitePath(N)}` }) });
      await c.$queryRawUnsafe("PRAGMA journal_mode = WAL");
      return makeLayer(c);
    }
    const url = o?.pool ? `${mongoUrl(N)}&maxPoolSize=${o.pool}` : mongoUrl(N);
    return makeLayer(new MongoClient_({ datasourceUrl: url } as never));
  },
};
