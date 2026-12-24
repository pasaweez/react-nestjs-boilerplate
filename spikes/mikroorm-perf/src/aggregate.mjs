// Aggregate raw/run-*.json -> results/mikroorm-perf-<date>.json (and a markdown table on stdout).
// Usage: node src/aggregate.mjs <date>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT, OPS } from "./data.mjs";

const date = process.argv[2];
const runs = readdirSync(path.join(ROOT, "raw")).filter((f) => /^run-\d+\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(path.join(ROOT, "raw", f), "utf8")));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const med = (a) => q(a, 0.5);
const names = Object.keys(runs[0].samples);
const result = {};
for (const n of names) {
  result[n] = {};
  for (const op of OPS) {
    const per = runs.map((r) => r.samples[n][op]);
    const medians = per.map(med);
    const pooled = per.flat();
    result[n][op] = { median_us: med(medians), runMedians_us: medians, spreadMin_us: Math.min(...medians), spreadMax_us: Math.max(...medians), p95_us: q(pooled, 0.95), p99_us: q(pooled, 0.99), n: pooled.length };
  }
}
// ratio vs plain kysely and vs mo-default, per op, from medians
const ratios = {};
for (const n of names) { ratios[n] = {}; for (const op of OPS) ratios[n][op] = { vsKysely: result[n][op].median_us / result["kysely"][op].median_us, vsMoDefault: result[n][op].median_us / result["mo-default"][op].median_us }; }
const out = {
  date, versions: { node: process.version, mikroOrm: "7.2.16", kysely: "0.29.10", betterSqlite3: "13.2.0" },
  method: { runs: runs.length, roundsPerRun: runs[0].rounds, warmupRounds: runs[0].warmup, variantsInterleaved: names, note: "All variants in one process per run; order of variants shuffled (seeded) for every op of every round (order=" + runs[0].order + "); own SQLite file per variant (copy of the same seed); numbers are relative, machine was shared" },
  machine: runs.map((r) => ({ run: r.runIdx, cpus: r.cpus, loadBefore: r.loadBefore, loadAfter: r.loadAfter, seconds: r.seconds, rssMB: r.rssMB })),
  pragmas: runs[0].pragmas,
  results: result, ratios,
};
writeFileSync(path.join(ROOT, "..", "..", "..", "results", `mikroorm-perf-${date}.json`), JSON.stringify(out, null, 1));
const f = (x) => Math.round(x).toLocaleString("en-US");
console.log("| variant | " + OPS.join(" | ") + " |\n|---|" + OPS.map(() => "---").join("|") + "|");
for (const n of names) console.log(`| ${n} | ` + OPS.map((op) => `${f(result[n][op].median_us)} (${f(result[n][op].spreadMin_us)}..${f(result[n][op].spreadMax_us)})`).join(" | ") + " |");
console.log("\np95/p99:");
for (const n of names) console.log(`| ${n} | ` + OPS.map((op) => `${f(result[n][op].p95_us)} / ${f(result[n][op].p99_us)}`).join(" | ") + " |");
console.log("\nx kysely:");
for (const n of names) console.log(`| ${n} | ` + OPS.map((op) => ratios[n][op].vsKysely.toFixed(2)).join(" | ") + " |");
