// Where does Prisma 8's listRecent200 time go on SQLite? raw node:sqlite vs ORM vs ORM select(id) vs ORM include nothing.
import { DatabaseSync } from "node:sqlite";
import { performance } from "node:perf_hooks";
import { openSqlite, applyPragmas } from "../../p8/dist/sqlite.js";
const path = "../data/prisma8.db";
const med = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const since = new Date(Date.now() - 24 * 3600e3);
async function time(label, fn, n = 300) { for (let i = 0; i < 50; i++) await fn(); const xs = []; for (let i = 0; i < n; i++) { const t = performance.now(); await fn(); xs.push((performance.now() - t) * 1000); } console.log(label.padEnd(44), Math.round(med(xs)), "us"); }
const raw = new DatabaseSync(path);
const st = raw.prepare("select id,mag,place,time,lat,lon from quakes where time >= ? and mag >= ? order by time desc limit 200");
await time("raw node:sqlite (prepared, ISO string param)", async () => st.all(since.toISOString(), 2.5));
const d = openSqlite(path); await applyPragmas(d);
await time("prisma8 ORM where/where/orderBy/limit(200)", () => d.orm.Quake.where((x) => x.time.gte(since)).where((x) => x.mag.gte(2.5)).orderBy((x) => x.time.desc()).limit(200).all());
await time("prisma8 ORM same, select('id')", () => d.orm.Quake.where((x) => x.time.gte(since)).where((x) => x.mag.gte(2.5)).orderBy((x) => x.time.desc()).limit(200).select("id").all());
await time("prisma8 ORM same, limit(1)", () => d.orm.Quake.where((x) => x.time.gte(since)).where((x) => x.mag.gte(2.5)).orderBy((x) => x.time.desc()).limit(1).all());
await time("prisma8 ORM getById (first)", () => d.orm.Quake.first({ id: "x" }));
const t0 = performance.now(); await import("@prisma/orm-sqlite/runtime"); console.log("import runtime (cached) ms", (performance.now() - t0).toFixed(1));
await d.close(); raw.close();
