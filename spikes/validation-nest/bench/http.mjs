// POST /areas at 16 connections, 5 runs interleaved A,B,A,B... for a valid and an invalid payload. Run: node bench/http.mjs
import { spawn, execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import autocannon from 'autocannon';
const { cases } = await import('../dist/bench/cases.js');
const payloads = { valid: cases[0][1], invalid: cases.find((c) => c[0].startsWith('two errors'))[1] };
const ports = { a: 3201, b: 3202, n: 3203 };
const procs = {};
for (const [v, port] of Object.entries(ports)) procs[v] = spawn('node', ['dist/src/server.js'], { env: { ...process.env, VARIANT: v, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const run = (v, kind, secs) => autocannon({ url: `http://127.0.0.1:${ports[v]}/areas`, method: 'POST', connections: 16, duration: secs, headers: { 'content-type': 'application/json', authorization: 'Bearer demo' }, body: JSON.stringify(payloads[kind]) });
for (const v of ['a', 'b', 'n']) for (const k of ['valid', 'invalid']) await run(v, k, 3); // warm-up
const res = [];
for (let i = 0; i < 5; i++) for (const k of ['valid', 'invalid']) for (const v of ['a', 'b', 'n']) {
  const r = await run(v, k, 8);
  const expected = k === 'valid' ? '2xx' : 'non2xx';
  res.push({ run: i, variant: v, payload: k, rps: r.requests.average, p50: r.latency.p50, p97_5: r.latency.p97_5, p99: r.latency.p99, max: r.latency.max, twoXX: r['2xx'], non2xx: r.non2xx, errors: r.errors, timeouts: r.timeouts });
  console.log(JSON.stringify(res.at(-1)));
}
const rss = Object.fromEntries(Object.entries(procs).map(([v, p]) => [v, Number(execSync(`ps -o rss= -p ${p.pid}`).toString().trim()) / 1024]));
Object.values(procs).forEach((p) => p.kill());
writeFileSync('results/autocannon.json', JSON.stringify({ loadavgAtEnd: os.loadavg(), rssMiBAfter: rss, res }, null, 2));
console.log('rss MiB', rss, 'load', os.loadavg());
