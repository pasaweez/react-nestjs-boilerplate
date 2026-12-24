// Harness. usage: node run.mjs bench|kill|misc|sched   (see README.md)
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import IORedis from 'ioredis';
import { connect } from '@nats-io/transport-node';
import { jetstreamManager } from '@nats-io/jetstream';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GO = path.join(ROOT, 'go/bin/qs');
const OUT = path.join(ROOT, 'data');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.timeOrigin + performance.now();
const load = () => execSync('sysctl -n vm.loadavg').toString().trim();
const CANDS = {
  bullmq: ['node', path.join(ROOT, 'ts/bullmq.mjs')],
  streams: ['node', path.join(ROOT, 'ts/streams.mjs')],
  'nats-ts': ['node', path.join(ROOT, 'ts/natsjs.mjs')],
  asynq: [GO, 'asynq'],
  watermill: [GO, 'wm'],
  'nats-go': [GO, 'natsgo'],
};
const argv = (c, mode) => { const [bin, ...a] = CANDS[c] ?? [GO, ...c]; return [bin, [...a, mode]]; };
const base = { REDIS_URL: 'redis://127.0.0.1:56800', REDIS_ADDR: '127.0.0.1:56800', NATS_URL: 'nats://127.0.0.1:56801' };

const ALL = [];
const killAll = () => ALL.forEach((h) => { try { h.p.kill('SIGKILL'); } catch {} });
process.on('exit', killAll);
function start(cand, mode, env, tag) {
  const [bin, args] = argv(cand, mode);
  const p = spawn(bin, args, { env: { ...process.env, ...base, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  const h = { p, pid: p.pid, lines: [], err: '', count: 0, ready: false, enqDone: false, exited: false, tag };
  let buf = '';
  p.stdout.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i); buf = buf.slice(i + 1); h.lines.push(l);
      if (l.startsWith('READY')) h.ready = true;
      else if (l.startsWith('ENQ_DONE')) h.enqDone = true;
      else if (l.startsWith('C ')) h.count = Number(l.slice(2));
    }
  });
  p.stderr.on('data', (d) => { h.err += d; });
  p.on('exit', () => { h.exited = true; });
  ALL.push(h);
  return h;
}
const until = async (f, ms, step = 50) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(step); } return false; };
const pct = (a, p) => a[Math.min(a.length - 1, Math.ceil(p * a.length) - 1)];
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; };

async function resetAll() {
  const r = new IORedis(base.REDIS_URL); await r.flushall(); r.disconnect();
  const nc = await connect({ servers: base.NATS_URL }); const jsm = await jetstreamManager(nc);
  for await (const s of jsm.streams.list()) await jsm.streams.delete(s.config.name);
  await nc.close();
}

async function benchRun(cand, run) {
  await resetAll();
  const N = 10000, tag = `r${run}-${cand}`;
  const ws = [0, 1, 2, 3].map((i) => start(cand, 'worker', { MODE: 'bench', NS: 'bench', OUT: path.join(OUT, `${tag}-w${i}.json`) }, tag));
  if (!(await until(() => ws.every((w) => w.ready), 30000))) throw new Error(`workers not ready ${cand}: ${ws.map((w) => w.err).join('|')}`);
  const loadBefore = load();
  const prod = start(cand, 'producer', { MODE: 'bench', NS: 'bench', N: String(N) }, tag);
  await until(() => prod.enqDone || prod.exited, 120000);
  const enqMs = Number((prod.lines.find((l) => l.startsWith('ENQ_DONE')) ?? 'ENQ_DONE NaN').split(' ')[1]);
  let last = 0, lastT = Date.now();
  const total = () => ws.reduce((s, w) => s + w.count, 0);
  while (total() < N && Date.now() - lastT < 30000) { await sleep(100); if (total() !== last) { last = total(); lastT = Date.now(); } }
  const rss = Number(execSync(`ps -o rss= -p ${ws.map((w) => w.pid).join(',')}`).toString().trim().split('\n').reduce((s, x) => s + Number(x), 0)) / 1024;
  ws.forEach((w) => w.p.kill('SIGTERM'));
  await until(() => ws.every((w) => w.exited), 10000);
  const lat = []; let minEnq = Infinity, maxDone = 0, n = 0;
  for (let i = 0; i < 4; i++) {
    const f = path.join(OUT, `${tag}-w${i}.json`);
    if (!fs.existsSync(f)) continue;
    const d = JSON.parse(fs.readFileSync(f)); n += d.n; lat.push(...d.lat); minEnq = Math.min(minEnq, d.minEnq); maxDone = Math.max(maxDone, d.maxDone);
    fs.unlinkSync(f);
  }
  lat.sort((a, b) => a - b);
  const sec = (maxDone - minEnq) / 1000;
  return { cand, run, loadBefore, produced: N, consumed: n, enqueueMs: enqMs, seconds: +sec.toFixed(2), jobsPerSec: Math.round(n / sec),
    latMs: { p50: +pct(lat, 0.5).toFixed(0), p95: +pct(lat, 0.95).toFixed(0), p99: +pct(lat, 0.99).toFixed(0), max: +lat[lat.length - 1].toFixed(0) },
    workersRssMB: +rss.toFixed(0), loadAfter: load() };
}

async function cmdBench() {
  const names = Object.keys(CANDS), results = [];
  console.error('warm-up');
  for (const c of names) { try { await benchRun(c, 0); } catch (e) { console.error('warmup fail', c, e.message); } }
  if (process.env.WARMONLY) return;
  for (let run = 1; run <= 5; run++) {
    const order = names.map((_, i) => names[(i + run - 1) % names.length]);
    for (const c of order) {
      try { const r = await benchRun(c, run); results.push(r); console.error(JSON.stringify(r)); }
      catch (e) { results.push({ cand: c, run, error: e.message }); console.error('FAIL', c, run, e.message); }
    }
  }
  fs.writeFileSync(path.join(OUT, 'bench-raw.json'), JSON.stringify({ os: os.release(), results }, null, 1));
}

// ---- kill test -------------------------------------------------------------
const KILL = { ...Object.fromEntries(Object.keys(CANDS).map((c) => [c, { c, env: {}, wait: 200000 }])) };
KILL.streams = { c: 'streams', env: { RECLAIM: '0' }, wait: 100000, label: 'streams-noreclaim' };
KILL['streams-reclaim'] = { c: 'streams', env: { RECLAIM: '1' }, wait: 200000 };

async function killRun(label, spec, rep) {
  const db = path.join(OUT, `kill-${label}-${rep}.db`);
  for (const x of ['', '-wal', '-shm']) fs.rmSync(db + x, { force: true });
  const NS = `kill-${label}`;
  const env = { MODE: 'kill', DB: db, NS, ...spec.env };
  const ws = [0, 1].map(() => start(spec.c, 'worker', env, label));
  if (!(await until(() => ws.every((w) => w.ready), 30000))) return { label, rep, error: 'not ready ' + ws.map((w) => w.err).join('|') };
  const prod = start(spec.c, 'producer', env, label);
  await until(() => prod.enqDone || prod.exited, 30000);
  const q = new DatabaseSync(db); q.exec('PRAGMA busy_timeout=5000');
  let marker = null;
  await until(() => { marker = q.prepare("SELECT pid, ts FROM attempts WHERE job_id='k-marker' ORDER BY ts LIMIT 1").get(); return !!marker; }, 30000, 20);
  if (!marker) return { label, rep, error: 'marker never started' };
  const killAt = Date.now();
  try { process.kill(marker.pid, 'SIGKILL'); } catch (e) { return { label, rep, error: 'kill failed ' + e.message }; }
  const doneAll = () => q.prepare('SELECT count(*) c FROM done').get().c === 11;
  const second = () => q.prepare("SELECT ts FROM attempts WHERE job_id='k-marker' ORDER BY ts LIMIT 1 OFFSET 1").get();
  let sec2 = null;
  await until(() => { sec2 ??= second(); return doneAll(); }, spec.wait, 200);
  sec2 ??= second();
  const doneAt = doneAll() ? Date.now() : null;
  const att = Object.fromEntries(q.prepare('SELECT job_id j, count(*) c FROM attempts GROUP BY job_id').all().map((r) => [r.j, r.c]));
  const comp = Object.fromEntries(q.prepare('SELECT job_id j, count(*) c FROM completions GROUP BY job_id').all().map((r) => [r.j, r.c]));
  const done = q.prepare('SELECT count(*) c FROM done').get().c;
  const res = {
    label, rep, loadBefore: load(), killedPid: marker.pid, markerAttempts: att['k-marker'] ?? 0, markerCompletions: comp['k-marker'] ?? 0,
    secondsKillToSecondAttempt: sec2 ? +((sec2.ts - killAt) / 1000).toFixed(1) : null,
    secondsKillToAllDone: doneAt ? +((doneAt - killAt) / 1000).toFixed(1) : null,
    enqueued: 11, doneDistinct: done, lost: 11 - done,
    jobsWithMoreThanOneAttempt: Object.entries(att).filter(([, c]) => c > 1).map(([j, c]) => `${j}:${c}`),
    jobsWithMoreThanOneCompletion: Object.entries(comp).filter(([, c]) => c > 1).map(([j, c]) => `${j}:${c}`),
  };
  ws.forEach((w) => { try { w.p.kill('SIGKILL'); } catch {} });
  q.close();
  return res;
}

async function cmdKill() {
  const results = [];
  for (let rep = 1; rep <= 3; rep++) {
    await resetAll();
    const labels = Object.keys(KILL).filter((l) => !process.env.ONLY || process.env.ONLY.split(',').includes(l));
    // Sequential. A first attempt ran all candidates at once and BullMQ failed in 3 of 3 reps
    // (marker never started, or 9 of 11 jobs left undone); alone it passed 3 of 3. Cause not found.
    for (const l of labels) {
      await resetAll();
      const r = await killRun(KILL[l].label ?? l, KILL[l], rep).catch((e) => ({ label: l, rep, error: String(e) }));
      killAll(); await sleep(500);
      results.push(r); console.error(JSON.stringify(r));
    }
  }
  fs.writeFileSync(path.join(OUT, 'kill-raw.json'), JSON.stringify({ results }, null, 1));
}

// ---- retry / delay ----------------------------------------------------------
async function cmdMisc() {
  const out = {};
  for (const mode of ['retry', 'delay']) {
    await resetAll();
    const hs = Object.keys(CANDS).map((c) => start(c, mode, { NS: `misc-${c}`, MODE: 'misc' }, c));
    await until(() => hs.every((h) => h.exited), 120000, 500);
    hs.forEach((h) => { out[`${h.tag}:${mode}`] = { stdout: h.lines.filter((l) => l.startsWith('{')).pop() ?? null, stderr: h.err.slice(0, 500) }; if (!h.exited) h.p.kill('SIGKILL'); });
  }
  fs.writeFileSync(path.join(OUT, 'misc-raw.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}

// ---- scheduler ---------------------------------------------------------------
const SCHED_TS = ['croner-nolock', 'croner-lock', 'bullmq', 'nats-schedule'];
const SCHED_GO = ['robfig-nolock', 'robfig-lock', 'gocron-nolock', 'gocron-locker-default', 'gocron-locker-tries1', 'gocron-elector', 'asynq-plain', 'asynq-unique'];
const EVERY = new Set(['asynq-plain', 'asynq-unique', 'nats-schedule']);
async function cmdSched() {
  await resetAll();
  const db = path.join(OUT, 'sched.db');
  for (const x of ['', '-wal', '-shm']) fs.rmSync(db + x, { force: true });
  const env = { SDB: db, NS: 'bench' };
  const loadBefore = load();
  const hs = [];
  for (const inst of ['A', 'B']) {
    for (const c of SCHED_TS) hs.push(spawn('node', [path.join(ROOT, 'ts/sched.mjs'), c, inst], { env: { ...process.env, ...base, ...env }, stdio: 'ignore' }));
    for (const c of SCHED_GO) hs.push(spawn(GO, ['sched', c, inst], { env: { ...process.env, ...base, ...env }, stdio: 'ignore' }));
  }
  const t0 = Date.now();
  await sleep(5 * 60 * 1000 + 5000);
  const loadAfter = load();
  hs.forEach((h) => h.kill('SIGKILL'));
  await sleep(500);
  const q = new DatabaseSync(db);
  const res = {};
  for (const { cand } of q.prepare('SELECT DISTINCT cand FROM ticks').all()) {
    const rows = q.prepare('SELECT inst, ts FROM ticks WHERE cand=? ORDER BY ts').all(cand);
    const groups = []; // cluster runs closer than 3 s: one logical tick
    for (const r of rows) { const g = groups[groups.length - 1]; if (g && r.ts - g[g.length - 1].ts < 3000) g.push(r); else groups.push([r]); }
    const sizes = {}; groups.forEach((g) => { sizes[g.length] = (sizes[g.length] ?? 0) + 1; });
    const insts = {}; rows.forEach((r) => { insts[r.inst] = (insts[r.inst] ?? 0) + 1; });
    let drift;
    if (!EVERY.has(cand)) { const d = groups.map((g) => g[0].ts % 10000).map((x) => (x > 5000 ? x - 10000 : x)).sort((a, b) => a - b); drift = { basis: 'ms after the 10 s boundary, first run in the tick', p50: Math.round(pct(d, 0.5)), max: Math.round(d[d.length - 1]), min: Math.round(d[0]) }; }
    else { const iv = groups.slice(1).map((g, i) => g[0].ts - groups[i][0].ts - 10000).map(Math.abs).sort((a, b) => a - b); drift = { basis: '|interval between ticks - 10 s| in ms (no wall-clock boundary for @every)', p50: Math.round(pct(iv, 0.5)), max: Math.round(iv[iv.length - 1]) }; }
    res[cand] = { totalRuns: rows.length, logicalTicks: groups.length, tickSizeHistogram: sizes, runsPerInstance: insts, drift };
  }
  const outp = { loadBefore, loadAfter, seconds: (Date.now() - t0) / 1000, expectedTicks: 30, results: res };
  fs.writeFileSync(path.join(OUT, 'sched-raw.json'), JSON.stringify(outp, null, 1));
  console.log(JSON.stringify(outp, null, 1));
}

const cmd = process.argv[2];
await { bench: cmdBench, kill: cmdKill, misc: cmdMisc, sched: cmdSched }[cmd]();
process.exit(0);
