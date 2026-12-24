// Prisma 6.19.3 on SQLite (Rust engine, no driver adapter). Variant for the "pin Prisma 6 for both DBs" question.
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { Candidate } from "../shared/domain.js";
import { sqlitePath } from "../shared/env.js";
import { PrismaClient } from "./generated/sqlite6/client.js";
import { makeLayer } from "./common.js";

const N = "prisma6sqlite";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const url = () => `file:${sqlitePath(N)}`;

export const prisma6sqlite: Candidate = {
  name: N,
  supports: ["sqlite"],
  async setup() {
    for (const s of ["", "-wal", "-shm"]) rmSync(sqlitePath(N) + s, { force: true });
    execFileSync("node", ["node_modules/prisma6/build/index.js", "db", "push", "--schema", "prisma/sqlite6.prisma", "--skip-generate"], { cwd: root, env: { ...process.env, DATABASE_URL: url() }, stdio: "pipe" });
  },
  async open() {
    const c = new PrismaClient({ datasourceUrl: url() } as never);
    await c.$queryRawUnsafe("PRAGMA journal_mode = WAL");
    return makeLayer(c);
  },
};
