// Build data/seed.db once: MikroORM schema generator DDL, rows inserted with plain better-sqlite3 (dates as epoch ms, as MikroORM stores them).
// Usage: node src/seed.mjs
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { MikroORM } from "@mikro-orm/sqlite";
import { sqlEntities } from "./entities.mjs";
import { DATA, dataset, mulberry32, AREAS_PER } from "./data.mjs";

const file = path.join(DATA, "seed.db");
for (const s of ["", "-wal", "-shm"]) rmSync(file + s, { force: true });
const orm = await MikroORM.init({ dbName: file, entities: sqlEntities, discovery: { warnWhenNoEntities: false } });
await orm.schema.create();
await orm.close();

const t0 = Date.now();
const ds = dataset(t0);
const db = new Database(file);
db.pragma("journal_mode = WAL");
const r = mulberry32(7);
db.transaction(() => {
  const u = db.prepare("insert into users (id,email,created_at) values (?,?,?)");
  ds.userIds.forEach((id, i) => u.run(id, `user${i}@bench.io`, t0));
  const a = db.prepare("insert into watch_areas (id,user_id,name,lat,lon,radius_km,min_magnitude) values (?,?,?,?,?,?,?)");
  let n = 0;
  for (const uid of ds.heavyIds) for (let k = 0; k < AREAS_PER; k++)
    a.run(`ar${String(n++).padStart(22, "0")}`, uid, `area-${k}`, r() * 180 - 90, r() * 360 - 180, 50 + k, 2.5);
  const span = 10 * 24 * 3600 * 1000;
  const q = db.prepare("insert into quakes (id,mag,place,time,lat,lon) values (?,?,?,?,?,?)");
  for (const id of ds.quakeIds) q.run(id, Math.round(r() * 80) / 10, "bench place", t0 - Math.floor(r() * span), r() * 180 - 90, r() * 360 - 180);
})();
db.pragma("wal_checkpoint(TRUNCATE)");
const c = (t) => db.prepare(`select count(*) n from ${t}`).get().n;
const rows = { users: c("users"), watch_areas: c("watch_areas"), quakes: c("quakes") };
const recent = db.prepare("select count(*) n from quakes where time >= ? and mag >= 2.5").get(Date.now() - 24 * 3600_000).n;
console.log({ rows, recent24hMag25: recent, t0 });
db.close();
writeFileSync(path.join(DATA, "seed-meta.json"), JSON.stringify({ t0 }));
