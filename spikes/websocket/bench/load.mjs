// usage: node load.mjs <ts|go> <adapter> <out.json> [clients=1000] [rooms=50] [seconds=60]
// 1,000 clients over 2 instances (A/B), 50 rooms, 1 msg/s/room, latency from server timestamp in payload.
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execP = promisify(execFile); // async: sync exec would block the generator's event loop and inflate latency
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { io } from 'socket.io-client';
import { freePorts, portOpen, ensureKeys, mint, startServer, flushRedis, sleep, now, load, pct, crossReady } from './lib.mjs';

const [impl, adapter, outFile, N = '1000', R = '50', SECS = '60'] = process.argv.slice(2);
const NC = +N, NR = +R, SEC = +SECS, IV = +(process.env.INTERVAL_MS ?? 1000); // IV < 1000 = more messages per second per room (headroom probe)
await ensureKeys(); flushRedis();
const base = (await freePorts(1))[0]; if (await portOpen(base + 1)) throw new Error('busy');
const A = startServer({ impl, adapter, port: base, instance: 'A' }), B = startServer({ impl, adapter, port: base + 1, instance: 'B' });
const servers = [A, B];
const psv = async (pid) => { const [t, rss] = (await execP('ps', ['-o', 'time=,rss=', '-p', String(pid)])).stdout.trim().split(/\s+/); const [m, s] = t.split(':'); return { cpu: +m * 60 + parseFloat(s), rssMB: +rss / 1024 }; };
const res = { impl, adapter, clients: NC, rooms: NR, seconds: SEC, interval_ms: IV, load_before: load(), versions: {} };
try {
  await A.healthy(); await B.healthy();
  res.cross_ready_ms = await crossReady(io, A, B, await mint('probe'));
  res.idle_rss_MB = (await Promise.all(servers.map((s) => psv(s.pid)))).map((x) => +x.rssMB.toFixed(1));
  const loopDelay = monitorEventLoopDelay({ resolution: 5 }); loopDelay.enable();
  const cpu0 = process.cpuUsage(); const wall0 = performance.now();

  // ---- connect NC clients: 50 per 100 ms. instance = floor(i/NR)%2, room = i%NR -> every room has NC/NR/2 clients on each instance
  const clients = []; const connectMs = []; let connectFail = 0, errors = [];
  const tok = await mint('load-user'); let measuring = false;
  const lat = []; const lost = { expected: 0, received: 0, dup: 0 };
  const connectOne = (i) => new Promise((resolve) => {
    const srv = servers[Math.floor(i / NR) % 2], room = i % NR;
    const t0 = performance.now();
    const c = io(srv.url, { auth: { token: tok }, transports: ['websocket'], reconnection: false, forceNew: true });
    const st = { c, room, seen: new Set(), dup: 0 };
    c.on('quake.new', (p) => { if (!measuring) return; const rx = now(); if (st.seen.has(p.seq)) { st.dup++; return; } st.seen.add(p.seq); lat.push(rx - p.ts); });
    c.on('connect', () => { connectMs.push(performance.now() - t0); c.emit('subscribe', { areaId: room }, (a) => { if (!a?.ok) errors.push('sub:' + JSON.stringify(a)); resolve(st); }); });
    c.on('connect_error', (e) => { connectFail++; errors.push(e.message); resolve(null); });
    c.on('disconnect', (r) => { if (measuring) errors.push('disconnect:' + r); });
  });
  const tConnect0 = performance.now(); const ps = [];
  for (let i = 0; i < NC; i += 50) { for (let j = i; j < Math.min(NC, i + 50); j++) ps.push(connectOne(j)); await sleep(100); }
  for (const st of await Promise.all(ps)) if (st) clients.push(st);
  res.connect_total_s = +((performance.now() - tConnect0) / 1000).toFixed(2);
  res.connected = clients.length; res.connect_fail = connectFail;
  res.connect_ms = { p50: +pct(connectMs, 50).toFixed(1), p95: +pct(connectMs, 95).toFixed(1), p99: +pct(connectMs, 99).toFixed(1), max: +Math.max(...connectMs).toFixed(1) };
  res.health_sockets = await Promise.all(servers.map((s) => fetch(`${s.url}/health`).then((r) => r.json()).then((h) => h.sockets)));
  res.rss_after_connect_MB = (await Promise.all(servers.map((s) => psv(s.pid)))).map((x) => +x.rssMB.toFixed(1));

  // ---- warm-up 5 s (messages ignored), then measure
  const roomsA = [...Array(NR / 2).keys()], roomsB = [...Array(NR / 2).keys()].map((x) => x + NR / 2);
  const start = (seconds) => Promise.all([[A, roomsA], [B, roomsB]].map(([s, rooms]) => fetch(`${s.url}/bench/start`, { method: 'POST', body: JSON.stringify({ rooms, seconds, intervalMs: IV }) })));
  await start(5); await sleep(8000); 
  const wasLoad = load();
  measuring = true; lat.length = 0; loopDelay.reset();
  const c0 = await Promise.all(servers.map((s) => psv(s.pid))); const gc0 = process.cpuUsage(); const w0 = performance.now();
  await start(SEC);
  const rssMax = [0, 0]; let redisStat = null;
  for (let t = 0; t < Math.ceil((SEC * IV) / 1000) + 3; t++) {
    await sleep(1000);
    (await Promise.all(servers.map((s) => psv(s.pid)))).forEach((x, k) => { rssMax[k] = Math.max(rssMax[k], x.rssMB); });
    if (t === Math.floor((SEC * IV) / 2000)) { execP('docker', ['stats', 'ws-redis', '--no-stream', '--format', '{{.CPUPerc}} {{.MemUsage}}']).then((r) => (redisStat = r.stdout.trim())).catch(() => {}); }
  }
  const w1 = performance.now(); const gc1 = process.cpuUsage(gc0); const c1 = await Promise.all(servers.map((s) => psv(s.pid)));
  measuring = false;
  const wall = (w1 - w0) / 1000;
  const expectedPer = SEC; let recv = 0, dup = 0, perClientLost = [];
  for (const st of clients) { recv += st.seen.size; dup += st.dup; perClientLost.push(expectedPer - st.seen.size); }
  res.messages = { expected: clients.length * expectedPer, received: recv, lost: clients.length * expectedPer - recv, duplicates: dup, clients_with_loss: perClientLost.filter((x) => x > 0).length };
  res.latency_ms = { n: lat.length, p50: +pct(lat, 50).toFixed(2), p95: +pct(lat, 95).toFixed(2), p99: +pct(lat, 99).toFixed(2), max: +lat.reduce((a, b) => (b > a ? b : a), 0).toFixed(2) };
  res.server = servers.map((s, k) => ({ inst: s.instance, cpu_pct_of_one_core: +(((c1[k].cpu - c0[k].cpu) / wall) * 100).toFixed(1), rss_max_MB: +rssMax[k].toFixed(1), rss_end_MB: +c1[k].rssMB.toFixed(1) }));
  res.generator = { cpu_pct_of_one_core: +((((gc1.user + gc1.system) / 1e6) / wall) * 100).toFixed(1), loop_delay_ms: { p50: +(loopDelay.percentile(50) / 1e6).toFixed(2), p99: +(loopDelay.percentile(99) / 1e6).toFixed(2), max: +(loopDelay.max / 1e6).toFixed(2) }, rss_MB: +(process.memoryUsage().rss / 1048576).toFixed(0) };
  res.redis_docker_stats_midrun = redisStat; res.errors = errors.slice(0, 5); res.error_count = errors.length; res.window_s = +wall.toFixed(1); res.load_at_measure_start = wasLoad;
  clients.forEach((s) => s.c.close());
} catch (e) { res.error = String(e.stack); console.log('ERROR', e.stack); }
finally { res.load_after = load(); fs.writeFileSync(outFile, JSON.stringify(res, null, 2)); console.log(JSON.stringify({ ...res, errors: undefined })); for (const s of servers) { try { s.proc.kill('SIGKILL'); } catch {} } process.exit(0); }
