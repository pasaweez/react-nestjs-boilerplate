// Frontend bench: Vite + React Router (mono/apps/web) vs Vite + TanStack Router (frontend/tsr).
// Interleaved runs (rr, tsr, rr, tsr ...) so both see similar machine load. Usage: node bench/frontend.mjs [runs]
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { loadavg } from 'node:os';
import { join, resolve } from 'node:path';
import http from 'node:http';
// undici fetch throws setTypeOfService EINVAL on this macOS build; use node:http
const get = (u) => new Promise((res, rej) => http.get(u, (r) => { r.resume(); r.on('end', () => res({ ok: r.statusCode === 200 })); }).on('error', rej));

const root = resolve(import.meta.dirname, '..');
const V = { rr: { dir: join(root, 'mono/apps/web'), port: 56510 }, tsr: { dir: join(root, 'frontend/tsr'), port: 56511 } };
const runs = Number(process.argv[2] ?? 5);
const vite = (d) => join(d, 'node_modules/.bin/vite');
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const out = { date: new Date().toISOString(), runs, node: process.version, variants: {} };
for (const k of Object.keys(V)) out.variants[k] = { buildMs: [], tscMs: [], devReadyMs: [], devFirstTransformMs: [], loadAvg: [] };

function sizes(dir) {
  const a = join(dir, 'dist/assets');
  let js = 0, css = 0, jsRaw = 0, files = 0, largest = 0;
  for (const f of readdirSync(a)) {
    const b = readFileSync(join(a, f));
    if (f.endsWith('.js')) { const g = gzipSync(b, { level: 9 }).length; js += g; jsRaw += b.length; files++; largest = Math.max(largest, g); }
    if (f.endsWith('.css')) css += gzipSync(b, { level: 9 }).length;
  }
  return { jsGzip: js, cssGzip: css, jsRaw, jsFiles: files, largestJsGzip: largest };
}

async function devStart(dir, port) {
  if (await get(`http://127.0.0.1:${port}/`).then(() => true, () => false)) throw new Error('port ' + port + ' already in use');
  const t0 = performance.now();
  const p = spawn(vite(dir), ['--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  let ready = null;
  while (performance.now() - t0 < 60000) {
    try { const r = await get(base + '/'); if (r.ok) { ready = performance.now() - t0; break; } } catch {}
    await new Promise((r) => setTimeout(r, 25));
  }
  const t1 = performance.now();
  await get(base + '/src/main.tsx'); // forces the first transform of the entry
  const first = performance.now() - t1;
  p.kill('SIGTERM'); await new Promise((r) => p.on('exit', r));
  return { ready, first, viteReported: /ready in (\d+) ms/.exec(log)?.[1] };
}

let lastSizes = {};
for (let i = 0; i < runs + 1; i++) { // run 0 is warm-up, not recorded
  for (const [k, { dir, port }] of Object.entries(V)) {
    rmSync(join(dir, 'dist'), { recursive: true, force: true });
    let t = performance.now();
    const b = spawnSync(vite(dir), ['build'], { cwd: dir, encoding: 'utf8' });
    const buildMs = performance.now() - t;
    if (b.status !== 0) throw new Error(k + ' build failed: ' + b.stderr + b.stdout);
    t = performance.now();
    const tsc = spawnSync(k === 'rr' ? join(root, 'mono/node_modules/.bin/tsc') : join(dir, 'node_modules/.bin/tsc'), ['--noEmit'], { cwd: dir, encoding: 'utf8' });
    const tscMs = performance.now() - t;
    if (tsc.status !== 0) throw new Error(k + ' tsc failed: ' + tsc.stdout);
    const d = await devStart(dir, port);
    if (i === 0) { lastSizes[k] = sizes(dir); continue; }
    const o = out.variants[k];
    o.buildMs.push(Math.round(buildMs)); o.tscMs.push(Math.round(tscMs));
    o.devReadyMs.push(Math.round(d.ready)); o.devFirstTransformMs.push(Math.round(d.first));
    o.loadAvg.push(loadavg()[0].toFixed(1));
  }
}
for (const [k, o] of Object.entries(out.variants)) {
  o.sizes = lastSizes[k];
  o.median = { buildMs: med(o.buildMs), tscMs: med(o.tscMs), devReadyMs: med(o.devReadyMs), devFirstTransformMs: med(o.devFirstTransformMs) };
  o.min = { buildMs: Math.min(...o.buildMs), devReadyMs: Math.min(...o.devReadyMs) };
  o.max = { buildMs: Math.max(...o.buildMs), devReadyMs: Math.max(...o.devReadyMs) };
}
writeFileSync(join(root, 'results/frontend.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(Object.fromEntries(Object.entries(out.variants).map(([k, o]) => [k, { ...o.median, ...o.sizes, min: o.min, max: o.max }])), null, 1));
