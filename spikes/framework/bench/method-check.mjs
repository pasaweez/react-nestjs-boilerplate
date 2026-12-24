// Main-session check: does 3x15 s vs 5x30 s move /health c64 req/s on a quiet machine?
// usage: node method-check.mjs <config> [<config> ...]
import { spawn } from 'node:child_process';
import autocannon from 'autocannon';
import { resolve, envFor } from './configs.mjs';

const PORT = 3299;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const load = (seconds) => autocannon({ url: `http://127.0.0.1:${PORT}/health`, connections: 64, duration: seconds });
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

for (const name of process.argv.slice(2)) {
  const cfg = resolve(name);
  const srv = spawn(cfg.cmd[0], cfg.cmd.slice(1), { cwd: cfg.cwd, env: envFor(cfg, PORT), stdio: 'ignore' });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch {} await sleep(100); }
  await load(5);
  const fast = [], slow = [];
  for (let k = 0; k < 3; k++) { fast.push((await load(15)).requests.average); await sleep(1500); }
  await load(10);
  for (let k = 0; k < 3; k++) { slow.push((await load(30)).requests.average); await sleep(1500); }
  console.log(JSON.stringify({ name, fast15: fast.map(Math.round), slow30: slow.map(Math.round), fastMedian: Math.round(median(fast)), slowMedian: Math.round(median(slow)) }));
  srv.kill();
  await sleep(1000);
}
