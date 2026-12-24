// Correctness gate: every variant must return the same data and store the same rows as plain Kysely; tx must roll back on throw.
// Usage: node src/verify.mjs   (writes results/verify.json)
import { copyFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { DATA, ROOT, dataset } from "./data.mjs";
import { VARIANTS } from "./variants.mjs";
import { readFileSync } from "node:fs";

const t0 = JSON.parse(readFileSync(path.join(DATA, "seed-meta.json"), "utf8")).t0;
const ds = dataset(t0);
const files = {};
for (const name of Object.keys(VARIANTS)) {
  const f = path.join(DATA, `verify-${name}.db`);
  for (const s of ["", "-wal", "-shm"]) rmSync(f + s, { force: true });
  copyFileSync(path.join(DATA, "seed.db"), f);
  files[name] = f;
}
const out = {};
const J = (x) => JSON.stringify(x);
const since = new Date(Date.now() - 24 * 3600_000);
const q = { id: "vfy-ins", mag: 3, place: "ins", time: new Date(t0 - 5000), lat: 1, lon: 2 };
const up = { id: ds.quakeIds[7], mag: 4.5, place: "ups", time: new Date(t0 - 9000), lat: 1, lon: 2 };
for (const [name, open] of Object.entries(VARIANTS)) {
  const r = { errors: [] };
  const v = await open(files[name]);
  const step = async (k, fn) => { try { r[k] = await fn(); } catch (e) { r.errors.push(`${k}: ${e?.message ?? e}`); } };
  await step("getById", async () => J(await v.getById(ds.userIds[3])));
  await step("getByIdMissing", async () => J(await v.getById("0".repeat(24))));
  await step("listAreas", async () => J(await v.listAreas(ds.heavyIds[3], 20)));
  await step("listRecent", async () => J(await v.listRecent(since, 2.5, 200)));
  await step("insert", () => v.insertQuake(q));
  await step("upsert", () => v.upsertQuake(up));
  await step("txCommit", () => v.txUserArea("vfy-tx@bench.io", "a".repeat(24), "b".repeat(24)));
  let threw = false;
  try { await v.txUserArea("vfy-fail@bench.io", "c".repeat(24), "d".repeat(24), true); } catch { threw = true; }
  r.txThrew = threw;
  r.pragmas = v.pragmas();
  await v.close();
  const db = new Database(files[name], { readonly: true });
  r.stored = J({
    ins: db.prepare("select id,mag,place,typeof(time) t,time,lat,lon from quakes where id='vfy-ins'").all(),
    up: db.prepare("select id,mag,place,typeof(time) t,time,lat,lon from quakes where id=?").all(up.id),
    tx: db.prepare("select id,email,typeof(created_at) t from users where email like 'vfy-%'").all(),
    txArea: db.prepare("select id,user_id,name from watch_areas where id in (?,?)").all("b".repeat(24), "d".repeat(24)),
  });
  db.close();
  out[name] = r;
}
const base = out["kysely"];
const summary = {};
for (const [name, r] of Object.entries(out)) {
  const diff = ["getById", "getByIdMissing", "listAreas", "listRecent"].filter((k) => r[k] !== base[k]);
  // stored: compare everything except created_at type/id of tx user (ids are fixed so identical)
  if (r.stored !== base.stored) diff.push("stored");
  summary[name] = { errors: r.errors, diffVsKysely: diff, txRolledBack: r.txThrew && !r.stored.includes("vfy-fail"), pragmas: r.pragmas };
}
console.log(JSON.stringify(summary, null, 1));
for (const [n, r] of Object.entries(out)) if (r.stored !== base.stored) console.log("STORED DIFF", n, r.stored, "\nBASE", base.stored);
writeFileSync(path.join(ROOT, "results", "verify.json"), JSON.stringify(summary, null, 1));
for (const f of Object.values(files)) for (const s of ["", "-wal", "-shm"]) rmSync(f + s, { force: true });
process.exit(0);
