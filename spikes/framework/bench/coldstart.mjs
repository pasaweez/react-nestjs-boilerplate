// Cold start: hyperfine over the Go launcher (process start to first 200 on /health), 10 runs, 2 warm-up runs.
// usage: node coldstart.mjs [config ...]   -> raw/coldstart-<config>.json
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { CONFIGS } from './configs.mjs';
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CONFIGS);
const PORT = 3300;
fs.mkdirSync(`${import.meta.dirname}/raw`, { recursive: true });
const summary = [];
for (const n of names) {
  const c = CONFIGS[n];
  const env = { ...process.env, ...(c.env ?? {}), NODE_ENV: 'production', RATE_LIMIT: 'off', DATABASE_URL: 'postgres://postgres:spike@127.0.0.1:55433/spike' };
  const cmd = [`${import.meta.dirname}/launcher/launcher`, PORT, c.cwd, ...c.cmd].map((s) => `'${s}'`).join(' ');
  const r = spawnSync('hyperfine', ['--warmup', '2', '--runs', '10', '--prepare', `while lsof -ti tcp:${PORT} >/dev/null; do sleep 0.05; done`,
    '--export-json', `${import.meta.dirname}/raw/coldstart-${n}.json`, '--style', 'basic', cmd], { env, encoding: 'utf8' });
  const m = JSON.parse(fs.readFileSync(`${import.meta.dirname}/raw/coldstart-${n}.json`, 'utf8')).results[0].measurements;
  const t = m.map((x) => x.time_wall_clock.value * 1000).sort((x, y) => x - y);
  const med = (t[4] + t[5]) / 2, mean = t.reduce((x, y) => x + y) / t.length;
  const fails = m.filter((x) => x.exit_code !== 0).length;
  const row = { config: n, runs: t.length, median_ms: +med.toFixed(1), mean_ms: +mean.toFixed(1), min_ms: +t[0].toFixed(1), max_ms: +t[t.length - 1].toFixed(1), failed_runs: fails };
  summary.push(row);
  console.log(JSON.stringify(row));
}
fs.writeFileSync(`${import.meta.dirname}/raw/coldstart-summary.json`, JSON.stringify(summary, null, 1));
