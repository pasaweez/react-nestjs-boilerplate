// Merge profile summaries, verify result and the Mongo API check into results/mikroorm-perf-<date>.json. Usage: node src/merge-results.mjs <date>
import { readFileSync, writeFileSync, readdirSync } from "node:fs"; import path from "node:path"; import { ROOT } from "./data.mjs";
const date = process.argv[2]; const R = path.join(ROOT, "..", "..", "..", "results");
const f = path.join(R, `mikroorm-perf-${date}.json`); const out = JSON.parse(readFileSync(f, "utf8"));
const parse = (txt) => { const groups = {}; let on = false; for (const l of txt.split("\n")) { if (l.startsWith("By group")) { on = true; continue; } if (on && l.trim() === "") break; const m = l.match(/^\s*([\d.]+)%\s+(\d+) ms\s+(.*)$/); if (on && m) groups[m[3]] = Number(m[1]); } return groups; };
const dir = path.join(ROOT, "raw", "prof"); const profiles = {};
for (const t of readdirSync(dir).filter((x) => x.endsWith(".txt"))) profiles[t.replace(".txt", "")] = { groupsPctOfCpuSamples: parse(readFileSync(path.join(dir, t), "utf8")) };
const summary = readFileSync(path.join(ROOT, "raw", "prof-summary.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
// driver share = every group whose name starts with "DB DRIVER"
for (const p of Object.values(profiles)) p.driverPct = Math.round(10 * Object.entries(p.groupsPctOfCpuSamples).filter(([k]) => k.startsWith("DB DRIVER")).reduce((a, [, v]) => a + v, 0)) / 10;
out.profile = { tool: "node:inspector Profiler (same format as node --cpu-prof), 100 us sampling, measured loop only, 4000 calls of listRecent200 after 1000 warm-up (getById: 20000 calls)", loadAvg: readFileSync(path.join(ROOT, "raw", "prof-load.txt"), "utf8").trim().split("\n"), timing: summary, profiles };
out.verify = JSON.parse(readFileSync(path.join(R, "..", "spikes", "mikroorm-perf", "results", "verify.json"), "utf8"));
out.mongoApiCheck = JSON.parse(readFileSync(path.join(R, "mikroorm-perf-mongo-api-check.json"), "utf8"));
writeFileSync(f, JSON.stringify(out, null, 1));
for (const [k, p] of Object.entries(profiles)) console.log(k, "driver%", p.driverPct);
