// Interleaved benchmark RR (framework mode, ssr:false) vs TSR. Usage: node bench/bench.mjs [runs=5]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
const get = (url) => new Promise((res, rej) => { const q = http.get(url, (r) => { r.resume(); res(r.statusCode); }); q.on('error', rej); q.setTimeout(5000, () => q.destroy(new Error('timeout'))); });
import { chromium } from '@playwright/test';
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const RUNS = Number(process.argv[2] ?? 5);
process.env.PATH = `${process.env.HOME}/.nvm/versions/node/v24.20.0/bin:${process.env.PATH}`;
const apps = {
  rr:  { dir: `${ROOT}/rr`,  port: 56611, build: ['react-router', 'build'], dev: ['react-router', 'dev', '--port', '56611', '--host', '127.0.0.1', '--strictPort'], typecheck: 'react-router typegen && tsc --noEmit', out: 'build/client', route: 'app/routes/login.tsx' },
  tsr: { dir: `${ROOT}/tsr`, port: 56612, build: ['vite', 'build'], dev: ['vite', '--port', '56612', '--strictPort', '--host', '127.0.0.1'], typecheck: 'tsc --noEmit', out: 'dist', route: 'src/routes/login.tsx' },
};
const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const stat = (a) => ({ median: Math.round(med(a)), min: Math.round(Math.min(...a)), max: Math.round(Math.max(...a)), runs: a.map(Math.round) });
const bin = (a, n) => `${a.dir}/node_modules/.bin/${n}`;
const rm = (p) => fs.rmSync(p, { recursive: true, force: true });
const load = () => os.loadavg()[0].toFixed(1);
const loads = [];

function timeCmd(a, cmd, args) { const t = performance.now(); const r = spawnSync(cmd, args, { cwd: a.dir, encoding: 'utf8' }); if (r.status !== 0) throw new Error(cmd + ' failed: ' + r.stderr + r.stdout); return performance.now() - t; }
function bundle(a) {
  const dir = path.join(a.dir, a.out, 'assets'); const js = []; let css = 0;
  for (const f of fs.readdirSync(dir)) {
    const g = zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length;
    if (f.endsWith('.js')) js.push([f, g]); if (f.endsWith('.css')) css += g;
  }
  js.sort((x, y) => y[1] - x[1]);
  return { jsFiles: js.length, jsGzipTotal: js.reduce((s, x) => s + x[1], 0), largestChunk: js[0][1], largestName: js[0][0], cssGzip: css, rawJs: fs.readdirSync(dir).filter((f) => f.endsWith('.js')).reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0) };
}
async function waitHttp(url, ms = 60000) { const t = Date.now(); while (Date.now() - t < ms) { try { if ((await get(url)) === 200) return; } catch {} await new Promise((r) => setTimeout(r, 20)); } throw new Error('timeout ' + url); }

async function devRun(a, browser) {
  rm(path.join(a.dir, 'node_modules/.vite')); rm(path.join(a.dir, '.react-router'));
  if (a === apps.rr) spawnSync(bin(a, 'react-router'), ['typegen'], { cwd: a.dir });
  const url = `http://127.0.0.1:${a.port}`;
  if (await get(url).then(() => true, () => false)) throw new Error('port busy ' + a.port);
  const t0 = performance.now();
  const p = spawn(bin(a, a.dev[0]), a.dev.slice(1), { cwd: a.dir, stdio: 'ignore', detached: true });
  const file = path.join(a.dir, a.route); const orig = fs.readFileSync(file, 'utf8');
  try {
    await waitHttp(url + '/'); const tReady = performance.now() - t0;
    const page = await browser.newPage();
    await page.goto(url + '/login', { waitUntil: 'commit' }); await page.waitForSelector('#email', { timeout: 60000 }); const tFirst = performance.now() - t0;
    await new Promise((r) => setTimeout(r, 1500));
    const hmr = [];
    for (let i = 1; i <= 3; i++) {
      const t = performance.now(); fs.writeFileSync(file, orig.replace('>m0<', `>m${i}<`));
      await page.waitForFunction((m) => document.querySelector('[data-testid=hmr]')?.textContent === m, `m${i}`, { timeout: 20000, polling: 'raf' });
      hmr.push(performance.now() - t); await new Promise((r) => setTimeout(r, 500));
    }
    await page.close();
    return { ready: tReady, firstPage: tFirst, hmr: med(hmr) };
  } finally { fs.writeFileSync(file, orig); try { process.kill(-p.pid, 'SIGKILL'); } catch {} await new Promise((r) => setTimeout(r, 800)); }
}

const res = { rr: { build: [], typecheck: [], ready: [], firstPage: [], hmr: [] }, tsr: { build: [], typecheck: [], ready: [], firstPage: [], hmr: [] } };
const browser = await chromium.launch();
for (let i = -1; i < RUNS; i++) { // i = -1 is warm-up, discarded
  for (const k of ['rr', 'tsr']) {
    const a = apps[k]; const r = res[k]; const warm = i < 0;
    rm(path.join(a.dir, a.out)); const b = timeCmd(a, bin(a, a.build[0]), a.build.slice(1));
    const tc = timeCmd(a, 'sh', ['-c', `export PATH=${a.dir}/node_modules/.bin:$PATH; ${a.typecheck}`]);
    const d = await devRun(a, browser);
    if (!warm) { r.build.push(b); r.typecheck.push(tc); r.ready.push(d.ready); r.firstPage.push(d.firstPage); r.hmr.push(d.hmr); loads.push(Number(load())); }
    console.log(`${warm ? 'warmup' : 'run ' + (i + 1)} ${k} build=${b | 0} tsc=${tc | 0} ready=${d.ready | 0} first=${d.firstPage | 0} hmr=${d.hmr | 0} load=${load()}`);
  }
}
await browser.close();
for (const k of ['rr', 'tsr']) { rm(path.join(apps[k].dir, apps[k].out)); timeCmd(apps[k], bin(apps[k], apps[k].build[0]), apps[k].build.slice(1)); }
const out = { date: new Date().toISOString(), runs: RUNS, loadavg1AtRunEnd: loads, node: process.version, cpus: os.cpus().length, versions: JSON.parse(fs.readFileSync(`${ROOT}/results/versions.json`, 'utf8')), apps: {} };
for (const k of ['rr', 'tsr']) out.apps[k] = { build: stat(res[k].build), typecheck: stat(res[k].typecheck), devReady: stat(res[k].ready), devFirstPage: stat(res[k].firstPage), hmr: stat(res[k].hmr), bundle: bundle(apps[k]) };
fs.writeFileSync(`${ROOT}/../../../results/router-2026-12-20.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out.apps, null, 1));
