// Bench entry. Usage (after `npm run build`):
//   node dist/bench/main.js seed <db> <cand,cand,...>
//   node dist/bench/main.js latency <db> <cands> <rounds> <warmup> <out.json>      all candidates in ONE process, interleaved
//   node dist/bench/main.js conc <db> <cand> <callers> <pool|0> <getById|listRecent200> <totalOps>
//   node dist/bench/main.js rss <db> <cand>                                      one candidate per process
//   node dist/bench/main.js cold <db> <cand>                                     process start -> first query -> exit (hyperfine)
import { writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { loadCandidate } from "../candidates.js";
import type { DataLayer, DbType } from "../shared/domain.js";
import { dataset, loadMeta, saveMeta, seed } from "./data.js";
import { makeOps, OPS } from "./ops.js";

const [mode, db, candArg, ...rest] = process.argv.slice(2) as [string, DbType, string, ...string[]];
const cands = (candArg ?? "").split(",").filter(Boolean);

async function main() {
  if (mode === "seed") {
    const t0 = Date.now(); saveMeta({ t0 });
    const ds = dataset(t0);
    for (const c of cands) {
      const cand = await loadCandidate(c); const s = performance.now();
      await cand.setup(db); const dl = await cand.open(db); await seed(dl, ds); await dl.close();
      console.log(`seeded ${c} ${db} in ${((performance.now() - s) / 1000).toFixed(1)}s`);
    }
  } else if (mode === "latency") {
    const [rounds, warmup, out] = [Number(rest[0]), Number(rest[1]), rest[2]!];
    const ds = dataset(loadMeta().t0);
    const layers: Record<string, DataLayer> = {};
    for (const c of cands) layers[c] = await (await loadCandidate(c)).open(db);
    const ops = makeOps(ds, Math.floor(Math.random() * 1e6) + 2);
    const samples: Record<string, Record<string, number[]>> = {};
    for (const c of cands) samples[c] = Object.fromEntries(OPS.map((o) => [o, [] as number[]]));
    for (let r = 0; r < warmup + rounds; r++) {
      const calls = ops.next();
      for (const op of OPS) {
        for (let k = 0; k < cands.length; k++) {
          const c = cands[(k + r) % cands.length]!; // rotate start every round
          const t = performance.now();
          await calls[op](layers[c]!);
          const us = (performance.now() - t) * 1000;
          if (r >= warmup) samples[c]![op]!.push(us);
        }
      }
    }
    for (const c of cands) await layers[c]!.close();
    writeFileSync(out, JSON.stringify({ db, rounds, warmup, samples }));
  } else if (mode === "conc") {
    const [cand, callers, pool, op, total] = [candArg!, Number(rest[0]), Number(rest[1]), rest[2] as "getById" | "listRecent200", Number(rest[3])];
    const ds = dataset(loadMeta().t0);
    const dl = await (await loadCandidate(cand)).open(db, pool ? { pool } : undefined);
    const ops = makeOps(ds, 99);
    for (let i = 0; i < 300; i++) await ops.next()[op](dl); // warm-up
    const lat: number[] = []; let left = total;
    const t0 = performance.now();
    await Promise.all(Array.from({ length: callers }, async () => {
      while (left-- > 0) { const call = ops.next()[op]; const t = performance.now(); await call(dl); lat.push((performance.now() - t) * 1000); }
    }));
    const secs = (performance.now() - t0) / 1000;
    lat.sort((a, b) => a - b);
    const q = (p: number) => lat[Math.min(lat.length - 1, Math.floor(p * lat.length))]!;
    console.log(JSON.stringify({ db, cand, callers, pool, op, n: lat.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), opsPerSec: lat.length / secs }));
    await dl.close();
  } else if (mode === "rss") {
    const ds = dataset(loadMeta().t0);
    const dl = await (await loadCandidate(candArg!)).open(db);
    const ops = makeOps(ds, 5);
    for (let r = 0; r < 250; r++) { const c = ops.next(); for (const op of OPS) await c[op](dl); }
    global.gc?.();
    const m = process.memoryUsage();
    console.log(JSON.stringify({ db, cand: candArg, rssMB: m.rss / 1048576, heapUsedMB: m.heapUsed / 1048576 }));
    await dl.close();
  } else if (mode === "cold") {
    const ds = dataset(loadMeta().t0);
    const dl = await (await loadCandidate(candArg!)).open(db);
    await dl.users.getById(ds.userIds[0]!);
    await dl.close();
  } else throw new Error(`unknown mode ${mode}`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
