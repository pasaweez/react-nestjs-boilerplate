import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { Candidate } from "../../ts/dist/shared/domain.js";
import { dropMongoDatabase, mongoUrl, sqlitePath } from "../../ts/dist/shared/env.js";
import { applyPragmas, makeSqliteLayer, openSqlite } from "./sqlite.js";
import { makeMongoLayer, makeMongoLayerWithDriverTx, openMongo, openMongoWithDriver } from "./mongo.js";

const N = "prisma8";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = (svc: string, url: string, ...args: string[]) =>
  execFileSync("node", [path.join(root, "node_modules/prisma/dist/prisma.js"), ...args], { cwd: path.join(root, svc), env: { ...process.env, DATABASE_URL: url, PRISMA_DISABLE_TELEMETRY: "1" }, stdio: "pipe" });

export const prisma8: Candidate = {
  name: N,
  supports: ["sqlite", "mongodb"],
  async setup(db) {
    if (db === "sqlite") { for (const s of ["", "-wal", "-shm"]) rmSync(sqlitePath(N) + s, { force: true }); cli("svc-sqlite", sqlitePath(N), "db", "init"); }
    else { await dropMongoDatabase(N); cli("svc-mongo", mongoUrl(N), "db", "init"); }
  },
  async open(db, o) {
    if (db === "sqlite") { const c = openSqlite(sqlitePath(N)); if (process.env.P8_PRAGMAS !== "default") await applyPragmas(c); return makeSqliteLayer(c); }
    const url = o?.pool ? `${mongoUrl(N)}&maxPoolSize=${o.pool}` : mongoUrl(N);
    if (process.env.P8_MONGO_TX === "driver") return makeMongoLayerWithDriverTx(openMongoWithDriver(url)); // workaround, see mongo.ts
    return makeMongoLayer(openMongo(url));
  },
};
