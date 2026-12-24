// One run: all variants in ONE process, interleaved, variant order shuffled (seeded) for every op of every round (ORDER=rotate for the old rotation).
// Usage: node src/bench.mjs <runIndex> <rounds> <warmup>      -> raw/run-<i>.json
import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { DATA, ROOT, OPS, dataset, makeOps, mulberry32 } from "./data.mjs";
import { VARIANTS } from "./variants.mjs";

const [runIdx, rounds, warmup] = process.argv.slice(2).map(Number);
const names = process.env.VARIANTS ? process.env.VARIANTS.split(",") : Object.keys(VARIANTS);
const ds = dataset(JSON.parse(readFileSync(path.join(DATA, "seed-meta.json"), "utf8")).t0);
const loadBefore = os.loadavg();
const v = {};
for (const n of names) {
  const f = path.join(DATA, `run-${n}.db`);
  for (const s of ["", "-wal", "-shm"]) rmSync(f + s, { force: true });
  copyFileSync(path.join(DATA, "seed.db"), f);
  v[n] = await VARIANTS[n](f);
}
// ORDER=random (default): a fresh random order of variants for every op of every round (seeded), so no variant always follows the same neighbour.
// ORDER=rotate: start index rotates each round (neighbours stay fixed; used for the first, order-biased pass).
const ORDER = process.env.ORDER ?? "random";
const rnd = mulberry32(7777 + runIdx);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ops = makeOps(ds, 1000 + runIdx);
const samples = Object.fromEntries(names.map((n) => [n, Object.fromEntries(OPS.map((o) => [o, []]))]));
const t0 = performance.now();
for (let r = 0; r < warmup + rounds; r++) {
  const calls = ops.next();
  for (const op of OPS) {
    const order = ORDER === "rotate" ? names.map((_, k) => (k + r) % names.length) : shuffle(names.map((_, k) => k));
    for (let k = 0; k < names.length; k++) {
      const n = names[order[k]];
      const t = performance.now();
      await calls[op](v[n]);
      const us = (performance.now() - t) * 1000;
      if (r >= warmup) samples[n][op].push(us);
    }
  }
}
const seconds = (performance.now() - t0) / 1000;
const pragmas = Object.fromEntries(names.map((n) => [n, v[n].pragmas()]));
const rssMB = process.memoryUsage().rss / 1048576;
for (const n of names) await v[n].close();
for (const n of names) for (const s of ["", "-wal", "-shm"]) rmSync(path.join(DATA, `run-${n}.db`) + s, { force: true });
writeFileSync(path.join(ROOT, "raw", `run-${runIdx}.json`), JSON.stringify({ order: ORDER, runIdx, rounds, warmup, seconds, loadBefore, loadAfter: os.loadavg(), cpus: os.cpus().length, rssMB, pragmas, samples }));
console.log(`run ${runIdx} done in ${seconds.toFixed(0)}s load ${loadBefore.map((x) => x.toFixed(1))} -> ${os.loadavg().map((x) => x.toFixed(1))}`);
process.exit(0);
