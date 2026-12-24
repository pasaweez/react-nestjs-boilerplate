// Profile target. Usage:
//   PROF=raw/prof-<variant>.cpuprofile node src/profile.mjs <variant> <op> <iterations>   (profiles only the measured loop via node:inspector; same format as `node --cpu-prof`)
//   node src/profile.mjs floor <op> <iterations>      plain better-sqlite3 prepared statement (no ORM, no Kysely): the driver floor
import { copyFileSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import Database from "better-sqlite3";
import inspector from "node:inspector";
import { DATA, dataset, makeOps } from "./data.mjs";
import { VARIANTS } from "./variants.mjs";

const [variant, op, iters] = [process.argv[2], process.argv[3], Number(process.argv[4])];
const ds = dataset(JSON.parse(readFileSync(path.join(DATA, "seed-meta.json"), "utf8")).t0);
const file = path.join(DATA, `prof-${variant}.db`);
for (const s of ["", "-wal", "-shm"]) rmSync(file + s, { force: true });
copyFileSync(path.join(DATA, "seed.db"), file);
const lat = [];
let call, next;
if (variant === "floor") {
  const db = new Database(file); db.pragma("journal_mode = WAL"); db.pragma("synchronous = NORMAL");
  const rec = db.prepare("select * from quakes where time >= ? and mag >= ? order by time desc limit 200");
  const one = db.prepare("select * from users where id = ? limit 1");
  call = op === "listRecent200" ? () => rec.all(Date.now() - 864e5, 2.5) : () => one.get(ds.userIds[(lat.length * 7) % 1000]);
} else {
  const v = await VARIANTS[variant](file);
  const ops = makeOps(ds, 5);
  // build the argument closures first so harness work (random ids, closures) is not in the profile
  const pre = Array.from({ length: 1000 + iters }, () => ops.next()[op]);
  let i = 0;
  call = () => pre[i++](v);
}
for (let i = 0; i < 1000; i++) await call();       // warm-up
lat.length = 0;
// profile only the measured loop (PROF=<out.cpuprofile>), 100 us sampling
let session;
if (process.env.PROF) { session = new inspector.Session(); session.connect(); await new Promise((r) => session.post("Profiler.enable", r)); await new Promise((r) => session.post("Profiler.setSamplingInterval", { interval: 100 }, r)); await new Promise((r) => session.post("Profiler.start", r)); }
const t0 = performance.now();
for (let i = 0; i < iters; i++) { const t = performance.now(); await call(); lat.push((performance.now() - t) * 1000); }
const total = performance.now() - t0;
if (session) { const { profile } = await new Promise((res) => session.post("Profiler.stop", (e, r) => res(r))); (await import("node:fs")).writeFileSync(process.env.PROF, JSON.stringify(profile)); }
lat.sort((a, b) => a - b);
console.log(JSON.stringify({ variant, op, iters, wallSeconds: total / 1000, medianUs: lat[lat.length >> 1], meanUs: (total * 1000) / iters }));
process.exit(0);
