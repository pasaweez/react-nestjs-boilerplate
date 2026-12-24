// Black-box scenario runner. Usage: node harness/run-scenarios.mjs <variantName|all> [scenario,...]
// Needs: fake-usgs (56201), res-toxiproxy (API 56210, proxy 56211), res-redis (56220).
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
const ROOT = new URL('..', import.meta.url).pathname;
// PORT_OFFSET shifts every port (the 2026-12-20 axios run used 1000 -> 57xxx); CONT_PREFIX renames containers (res-* -> hc-*).
const OFF = Number(process.env.PORT_OFFSET ?? 0), CP = process.env.CONT_PREFIX ?? 'res';
const P = (n) => n + OFF;
const FAKE = `http://127.0.0.1:${P(56201)}`, TOXI = `http://127.0.0.1:${P(56210)}`;
const NODE = process.execPath;
const fixture = JSON.parse(fs.readFileSync(ROOT + 'fixture/all_hour.geojson', 'utf8'));
const mags = fixture.features.map((f) => f.properties.mag).filter((m) => m !== null);

const VARIANTS = {
  'go-rh-goredis':      { port: P(56230), cmd: '/tmp/res-go', args: [], env: { HTTPLIB: 'retryablehttp', CACHELIB: 'goredis' } },
  'go-rh-rueidis':      { port: P(56231), cmd: '/tmp/res-go', args: [], env: { HTTPLIB: 'retryablehttp', CACHELIB: 'rueidis' } },
  'go-fs-goredis':      { port: P(56232), cmd: '/tmp/res-go', args: [], env: { HTTPLIB: 'failsafe', CACHELIB: 'goredis' } },
  'go-fs-rueidis':      { port: P(56233), cmd: '/tmp/res-go', args: [], env: { HTTPLIB: 'failsafe', CACHELIB: 'rueidis' } },
  'ts-exc-fetch-ioredis':   { port: P(56240), cmd: NODE, args: [ROOT + 'ts/src/main.ts', 'exceptions'], env: { HTTPLIB: 'fetch', CACHELIB: 'ioredis' } },
  'ts-exc-ky-ioredis':      { port: P(56241), cmd: NODE, args: [ROOT + 'ts/src/main.ts', 'exceptions'], env: { HTTPLIB: 'ky', CACHELIB: 'ioredis' } },
  'ts-exc-fetch-noderedis': { port: P(56242), cmd: NODE, args: [ROOT + 'ts/src/main.ts', 'exceptions'], env: { HTTPLIB: 'fetch', CACHELIB: 'noderedis' } },
  'ts-exc-axios-ioredis':      { port: P(56245), cmd: NODE, args: [ROOT + 'ts/src/main.ts', 'exceptions'], env: { HTTPLIB: 'axios', CACHELIB: 'ioredis' } },
  'ts-exc-axiosfetch-ioredis': { port: P(56246), cmd: NODE, args: [ROOT + 'ts/src/main.ts', 'exceptions'], env: { HTTPLIB: 'axios-fetch', CACHELIB: 'ioredis' } },
  'ts-exc-nestaxios-ioredis':  { port: P(56247), cmd: NODE, args: [ROOT + 'ts/src/main.ts', 'exceptions'], env: { HTTPLIB: 'nest-axios', CACHELIB: 'ioredis' } },
  'ts-exc-nesthc-ioredis':     { port: P(56248), cmd: NODE, args: [ROOT + 'ts/src/main.ts', 'exceptions'], env: { HTTPLIB: 'nest-http-client', CACHELIB: 'ioredis' } },
  'ts-neverthrow':          { port: P(56243), cmd: NODE, args: [ROOT + 'ts/src/main.ts', 'neverthrow'], env: { HTTPLIB: 'fetch', CACHELIB: 'ioredis' } },
  'ts-effect':              { port: P(56244), cmd: NODE, args: [ROOT + 'ts/src/main.ts', 'effect'], env: { HTTPLIB: 'fetch', CACHELIB: 'ioredis' } },
};

const j = (u, o) => fetch(u, o);
const ctl = (b) => j(FAKE + '/ctl', { method: 'POST', body: JSON.stringify(b) });
const fakeHits = async () => (await (await j(FAKE + '/stats')).json()).hits;
const sh = (...a) => execFileSync('docker', a, { encoding: 'utf8' });
const flush = () => sh('exec', `${CP}-redis`, 'redis-cli', 'flushall');
async function resetToxics() { for (const t of ['lat', 'rst']) await j(`${TOXI}/proxies/usgs/toxics/${t}`, { method: 'DELETE' }); }
async function addToxic(b) { await j(`${TOXI}/proxies/usgs/toxics`, { method: 'POST', body: JSON.stringify(b) }); }

async function reset() {
  await ctl({ mode: 'ok', delayMs: 0 }); await j(FAKE + '/reset', { method: 'POST' });
  await resetToxics(); try { sh('start', `${CP}-redis`); } catch {}
  for (let i = 0; i < 50; i++) { try { if (sh('exec', `${CP}-redis`, 'redis-cli', 'ping').includes('PONG')) break; } catch {} await sleep(100); }
  flush();
}

async function start(v, extra = {}) {
  const V = VARIANTS[v];
  const env = { ...process.env, PORT: String(V.port), UPSTREAM_URL: `http://127.0.0.1:${P(56211)}/feed`, REDIS_URL: `redis://127.0.0.1:${P(56220)}`, REDIS_ADDR: `127.0.0.1:${P(56220)}`, ...V.env, ...extra };
  const p = spawn(V.cmd, V.args, { env, stdio: ['ignore', 'pipe', 'pipe'], cwd: ROOT + (V.cmd === NODE ? 'ts' : 'go') });
  let log = ''; p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  let exited = null; p.on('exit', (c) => (exited = c));
  const base = `http://127.0.0.1:${V.port}`;
  for (let i = 0; i < 100; i++) {
    if (exited !== null) return { ok: false, log, kill() {} };
    try { if ((await j(base + '/health')).ok) return { ok: true, base, log: () => log, kill: () => p.kill('SIGKILL') }; } catch {}
    await sleep(100);
  }
  p.kill('SIGKILL'); return { ok: false, log };
}
const attempts = async (app) => (await (await j(app.base + '/debug/stats')).json()).attempts;
async function get(app, q = 'minMag=0') {
  const t = performance.now(); const r = await j(`${app.base}/quakes?${q}`);
  const body = await r.json().catch(() => null);
  return { status: r.status, code: body?.code, msg: body?.message, cache: r.headers.get('x-cache'), n: body?.quakes?.length, ms: Math.round(performance.now() - t) };
}

const checks = [];
const rec = (variant, scenario, name, pass, detail) => { checks.push({ variant, scenario, name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${variant} ${scenario} ${name} ${detail ?? ''}`); };

const SCENARIOS = {
  async happy(v) {
    await reset(); const app = await start(v); if (!app.ok) return rec(v, 'happy', 'boot', false, app.log);
    const a = await get(app, 'minMag=1.5'), b = await get(app, 'minMag=1.5');
    rec(v, 'happy', 'miss then hit, 1 upstream call', a.status === 200 && a.cache === 'miss' && b.cache === 'hit' && (await fakeHits()) === 1, JSON.stringify({ a, b }));
    rec(v, 'happy', 'minMag filter', a.n === mags.filter((m) => m >= 1.5).length, `got ${a.n}, expected ${mags.filter((m) => m >= 1.5).length}`);
    app.kill();
  },
  async latency(v) {
    await reset(); const app = await start(v); await addToxic({ name: 'lat', type: 'latency', attributes: { latency: 3000 } });
    const r = await get(app); const at = await attempts(app);
    rec(v, 'latency-3s', '503 UPSTREAM_TIMEOUT, 4 attempts', r.status === 503 && r.code === 'UPSTREAM_TIMEOUT' && at === 4, JSON.stringify({ ...r, attempts: at }));
    rec(v, 'latency-3s', 'bounded time (<12 s)', r.ms < 12000, `${r.ms} ms`);
    app.kill();
  },
  async reset(v) {
    await reset(); const app = await start(v); await addToxic({ name: 'rst', type: 'reset_peer', attributes: { timeout: 0 } });
    const r = await get(app); const at = await attempts(app);
    rec(v, 'reset_peer', '502 UPSTREAM_ERROR, 4 attempts', r.status === 502 && r.code === 'UPSTREAM_ERROR' && at === 4, JSON.stringify({ ...r, attempts: at }));
    app.kill();
  },
  async fivexx(v) {
    await reset(); const app = await start(v); await ctl({ mode: 's503' });
    const r = await get(app); const h = await fakeHits();
    rec(v, '5xx', '502 UPSTREAM_ERROR, 4 upstream calls', r.status === 502 && r.code === 'UPSTREAM_ERROR' && h === 4, JSON.stringify({ ...r, hits: h }));
    app.kill();
  },
  async fourxx(v) {
    await reset(); const app = await start(v); await ctl({ mode: 's404' });
    const r = await get(app); const h = await fakeHits();
    rec(v, '4xx', '502 UPSTREAM_ERROR, 1 upstream call (no retry)', r.status === 502 && r.code === 'UPSTREAM_ERROR' && h === 1, JSON.stringify({ ...r, hits: h }));
    app.kill();
  },
  async baddata(v) {
    await reset(); const app = await start(v);
    for (const mode of ['badjson', 'badshape']) {
      await j(FAKE + '/reset', { method: 'POST' }); await ctl({ mode }); const r = await get(app); const h = await fakeHits();
      rec(v, 'bad-data', `${mode}: 502 UPSTREAM_BAD_DATA, 1 call`, r.status === 502 && r.code === 'UPSTREAM_BAD_DATA' && h === 1, JSON.stringify({ ...r, hits: h }));
    }
    app.kill();
  },
  async stale(v) {
    await reset(); const app = await start(v, { FRESH_MS: '1000' }); await get(app); await sleep(1200); await ctl({ mode: 's503' });
    const r = await get(app); rec(v, 'stale', '5xx with stale cache -> 200 x-cache stale', r.status === 200 && r.cache === 'stale' && r.n === mags.length, JSON.stringify(r));
    await ctl({ mode: 'ok' }); await addToxic({ name: 'lat', type: 'latency', attributes: { latency: 3000 } });
    const r2 = await get(app); rec(v, 'stale', 'timeout with stale cache -> 200 stale', r2.status === 200 && r2.cache === 'stale', JSON.stringify(r2));
    app.kill();
  },
  async breaker(v) {
    await reset(); let app = await start(v); await ctl({ mode: 's503' });
    const c1 = await get(app), h1 = await fakeHits(); const c2 = await get(app), h2 = await fakeHits(); const c3 = await get(app), h3 = await fakeHits();
    rec(v, 'breaker', 'opens after 5 failures (hits 4,5,5)', h1 === 4 && h2 === 5 && h3 === 5, JSON.stringify({ h1, h2, h3, c2, c3 }));
    rec(v, 'breaker', 'open circuit fails fast (<100 ms) as 502 UPSTREAM_ERROR', c3.status === 502 && c3.code === 'UPSTREAM_ERROR' && c3.ms < 100, JSON.stringify(c3));
    await ctl({ mode: 'ok' }); await sleep(3000); const c4 = await get(app);
    rec(v, 'breaker', 'still open after 3 s with default 30 s window', c4.status === 502 && (await fakeHits()) === 5, JSON.stringify(c4));
    app.kill();
    await reset(); app = await start(v, { BREAKER_OPEN_MS: '2000' }); await ctl({ mode: 's503' }); await get(app); await get(app);
    await ctl({ mode: 'ok' }); await sleep(2300); const c5 = await get(app);
    rec(v, 'breaker', 'half-open probe closes circuit after 2 s window', c5.status === 200, JSON.stringify(c5));
    app.kill();
  },
  async redisdown(v) {
    await reset(); const app = await start(v); await get(app); // prime and prove cache works
    sh('stop', `${CP}-redis`);
    const a = await get(app), b = await get(app); const h = await fakeHits();
    rec(v, 'redis-down', 'serves from upstream when Redis is stopped', a.status === 200 && a.cache === 'miss' && b.cache === 'miss', JSON.stringify({ a, b, hits: h }));
    await ctl({ mode: 's503' }); const c = await get(app);
    rec(v, 'redis-down', 'Redis down + upstream down -> 502 (no stale source)', c.status === 502, JSON.stringify(c));
    await ctl({ mode: 'ok' });
    sh('start', `${CP}-redis`); const t0 = performance.now(); let rec_ms = null;
    for (let i = 0; i < 80 && rec_ms === null; i++) { await get(app); const x = await get(app); if (x.cache === 'hit') rec_ms = Math.round(performance.now() - t0); else await sleep(250); }
    rec(v, 'redis-restart', 'cache works again with no process restart (R4)', rec_ms !== null, `recovered ${rec_ms} ms after docker start returned`);
    app.kill();
  },
  async redisboot(v) {
    await reset(); sh('stop', `${CP}-redis`); const app = await start(v);
    if (!app.ok) { rec(v, 'redis-down-at-boot', 'process boots with Redis down', false, 'exited: ' + String(app.log).split('\n').find((l) => l.trim())?.slice(0, 160)); sh('start', `${CP}-redis`); return; }
    const a = await get(app); rec(v, 'redis-down-at-boot', 'boots and serves with Redis down', a.status === 200, JSON.stringify(a));
    sh('start', `${CP}-redis`); const t0 = performance.now(); let ms = null;
    for (let i = 0; i < 80 && ms === null; i++) { await get(app); const x = await get(app); if (x.cache === 'hit') ms = Math.round(performance.now() - t0); else await sleep(250); }
    rec(v, 'redis-down-at-boot', 'connects once Redis appears', ms !== null, `${ms} ms`);
    app.kill();
  },
  async stampede(v) {
    for (const sf of ['0', '1', '0', '1', '0', '1']) { // 3 reps each; SF=0 may open the breaker (see report)
      await reset(); await Promise.all(Array.from({ length: 100 }, () => j(`http://127.0.0.1:${P(56211)}/feed`).then((r) => r.text()))); // warm the Toxiproxy->host path with 100 parallel connections
      await j(FAKE + '/reset', { method: 'POST' }); const app = await start(v, { SINGLEFLIGHT: sf }); await ctl({ delayMs: 300 });
      const rs = await Promise.all(Array.from({ length: 100 }, () => get(app))); const h = await fakeHits();
      const ok = rs.every((r) => r.status === 200);
      rec(v, 'stampede', `SINGLEFLIGHT=${sf}: 100 concurrent cold misses -> upstream calls`, (sf === '1' ? ok && h === 1 : h > 1), `upstream=${h} allOk=${ok} statuses=${JSON.stringify(rs.reduce((a, r) => ((a[r.status + (r.code ? ' ' + r.code + ' ' + String(r.msg).slice(0, 90) : '')] = (a[r.status + (r.code ? ' ' + r.code + ' ' + String(r.msg).slice(0, 90) : '')] ?? 0) + 1), a), {}))}`);
      if (process.env.SHOWLOG && (!ok || h > (sf === '1' ? 1 : 100))) console.log([...new Set(app.log().split('\n'))].slice(0, 8).join('\n'));
      app.kill();
    }
  },
};

const want = process.argv[2] ?? 'all';
const only = process.argv[3]?.split(',');
const names = want === 'all' ? Object.keys(VARIANTS) : want.split(',');
for (const v of names) for (const [s, fn] of Object.entries(SCENARIOS)) {
  if (only && !only.includes(s)) continue;
  try { await fn(v); } catch (e) { rec(v, s, 'runner error', false, String(e)); try { sh('start', `${CP}-redis`); } catch {} }
}
await reset();
const out = ROOT + `results/scenarios-${names.join('+')}.json`;
fs.writeFileSync(out, JSON.stringify(checks, null, 1));
console.log(`\n${checks.filter((c) => c.pass).length}/${checks.length} passed -> ${out}`);
