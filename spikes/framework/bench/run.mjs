// Resumable benchmark harness. One raw JSON per cell (config x endpoint x connections): raw/<config>/<endpoint>-c<N>.json
// usage (see README): sh -c 'ulimit -n 65536; node run.mjs --configs ts-express,go-chi [--conns 1,16,64,256] [--duration 30] [--warmup 10] [--runs 5] [--workers 4] [--out raw]'
import autocannon from 'autocannon';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { resolve, envFor } from './configs.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const configs = arg('configs', '').split(',').filter(Boolean);
const CONNS = arg('conns', '1,16,64,256').split(',').map(Number);
const DURATION = Number(arg('duration', 30)), WARMUP = Number(arg('warmup', 10)), RUNS = Number(arg('runs', 5));
const WORKERS = Number(arg('workers', 4));
const OUT = arg('out', `${import.meta.dirname}/raw`);
const PORT = 3200;
const BASE = `http://127.0.0.1:${PORT}`;
const ENDPOINTS = [
  { name: 'health', path: '/health', auth: false },
  { name: 'quakes', path: '/public/quakes?minMag=4', auth: false },
  { name: 'areas', path: '/me/areas', auth: true },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const descendants = (pid) => {
  const out = [pid];
  try { for (const c of execFileSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' }).split('\n').filter(Boolean)) out.push(...descendants(Number(c))); } catch {}
  return out;
};
const parseTime = (t) => { const [m, s] = t.trim().split(':'); return Number(m) * 60 + Number(s); }; // "M:SS.ss"
const sampleProc = (pid) => {
  let rss = 0, cpu = 0;
  for (const p of descendants(pid)) {
    try {
      const [r, t] = execFileSync('ps', ['-o', 'rss=,time=', '-p', String(p)], { encoding: 'utf8' }).trim().split(/\s+/);
      rss += Number(r) / 1024; cpu += parseTime(t);
    } catch {}
  }
  return { rssMb: rss, cpuSec: cpu };
};

async function token() {
  const r = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'demo@example.com', password: 'password123' }) });
  return (await r.json()).accessToken;
}

async function load(url, conns, seconds, headers) {
  const w = conns >= 16 ? Math.min(WORKERS, conns) : 0;
  const samples = [];
  let prev = sampleProc(server.pid), prevSelf = process.cpuUsage(), prevT = performance.now();
  const timer = setInterval(() => {
    const now = performance.now(), cur = sampleProc(server.pid), self = process.cpuUsage();
    const dt = (now - prevT) / 1000;
    samples.push({ rssMb: cur.rssMb, serverCpuPct: ((cur.cpuSec - prev.cpuSec) / dt) * 100, loadToolCpuPct: (((self.user + self.system) - (prevSelf.user + prevSelf.system)) / 1e6 / dt) * 100 });
    prev = cur; prevSelf = self; prevT = now;
  }, 1000);
  const r = await autocannon({ url, connections: conns, duration: seconds, workers: w || undefined, headers, timeout: 10 });
  clearInterval(timer);
  const s = samples.slice(1); // drop first (ramp) sample
  return {
    reqPerSec: r.requests.average, reqPerSecP1: r.requests.p1, totalRequests: r.requests.total,
    latencyMs: { avg: r.latency.average, p50: r.latency.p50, p90: r.latency.p90, p97_5: r.latency.p97_5, p99: r.latency.p99, max: r.latency.max },
    errors: r.errors, timeouts: r.timeouts, non2xx: r.non2xx, twoXX: r['2xx'],
    rssMbMedian: median(s.map((x) => x.rssMb)), rssMbMax: Math.max(...s.map((x) => x.rssMb)),
    serverCpuPctMedian: median(s.map((x) => x.serverCpuPct)), serverCpuPctMax: Math.max(...s.map((x) => x.serverCpuPct)),
    loadToolCpuPctMedian: median(s.map((x) => x.loadToolCpuPct)), loadToolCpuPctMax: Math.max(...s.map((x) => x.loadToolCpuPct)),
    loadToolThreads: w || 1, loadAvg1m: os.loadavg()[0],
  };
}

let server;
for (const name of configs) {
  const cfg = resolve(name);
  const dir = `${OUT}/${name}`;
  fs.mkdirSync(dir, { recursive: true });
  const todo = ENDPOINTS.flatMap((e) => CONNS.map((c) => ({ e, c }))).filter(({ e, c }) => !fs.existsSync(`${dir}/${e.name}-c${c}.json`));
  if (!todo.length) { console.log(name, 'complete, skipping'); continue; }
  execFileSync(`${import.meta.dirname}/../db/reset.sh`, { stdio: 'ignore' });
  server = spawn(cfg.cmd[0], cfg.cmd.slice(1), { cwd: cfg.cwd, env: envFor(cfg, PORT), stdio: 'ignore', detached: true });
  for (let i = 0; ; i++) {
    try { if ((await fetch(BASE + '/health')).status === 200) break; } catch {}
    if (i > 200) throw new Error('server did not start: ' + name);
    await sleep(100);
  }
  await sleep(2000);
  const idle = sampleProc(server.pid);
  console.log(new Date().toISOString(), name, 'up pid', server.pid, 'idleRssMb', idle.rssMb.toFixed(1));
  for (const { e, c } of todo) {
    const hdr = async () => (e.auth ? { authorization: `Bearer ${await token()}` } : {});
    const t0 = Date.now();
    const warm = await load(BASE + e.path, c, WARMUP, await hdr());
    const runs = [];
    for (let k = 0; k < RUNS; k++) { runs.push(await load(BASE + e.path, c, DURATION, await hdr())); await sleep(1500); }
    const rec = { config: name, endpoint: e.name, connections: c, durationSec: DURATION, warmupSec: WARMUP, idleRssMb: idle.rssMb, warmup: warm, runs, finished: new Date().toISOString() };
    fs.writeFileSync(`${dir}/${e.name}-c${c}.json`, JSON.stringify(rec));
    const rps = runs.map((x) => x.reqPerSec);
    console.log(name, e.name, 'c' + c, 'median rps', Math.round(median(rps)), 'p99', median(runs.map((x) => x.latencyMs.p99)), 'errs', runs.reduce((a, x) => a + x.errors + x.timeouts + x.non2xx, 0), 'tool cpu', Math.round(median(runs.map((x) => x.loadToolCpuPctMedian))), 'srv cpu', Math.round(median(runs.map((x) => x.serverCpuPctMedian))), 'rss', Math.round(median(runs.map((x) => x.rssMbMedian))), 'secs', Math.round((Date.now() - t0) / 1000));
  }
  try { process.kill(-server.pid, 'SIGKILL'); } catch {}
  await sleep(1500);
}
