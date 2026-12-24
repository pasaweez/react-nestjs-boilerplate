// Aggregates raw/<config>/<endpoint>-c<N>.json into ../../../../results/framework-<date>.json and prints markdown tables.
import fs from 'node:fs';
const RAW = `${import.meta.dirname}/raw`;
const DATE = process.argv[2] || '2026-12-19';
const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const stat = (a) => ({ median: med(a), min: Math.min(...a), max: Math.max(...a) });
const cells = [];
for (const cfg of fs.readdirSync(RAW).filter((d) => fs.statSync(`${RAW}/${d}`).isDirectory())) {
  for (const f of fs.readdirSync(`${RAW}/${cfg}`).filter((x) => x.endsWith('.json'))) {
    const j = JSON.parse(fs.readFileSync(`${RAW}/${cfg}/${f}`));
    const r = j.runs;
    cells.push({
      config: cfg, endpoint: j.endpoint, connections: j.connections, runs: r.length, durationSec: j.durationSec, warmupSec: j.warmupSec,
      reqPerSec: stat(r.map((x) => x.reqPerSec)),
      latencyMs: Object.fromEntries(['p50', 'p90', 'p97_5', 'p99'].map((k) => [k, stat(r.map((x) => x.latencyMs[k]))])),
      errors: r.reduce((a, x) => a + x.errors, 0), timeouts: r.reduce((a, x) => a + x.timeouts, 0), non2xx: r.reduce((a, x) => a + x.non2xx, 0),
      totalRequests: r.reduce((a, x) => a + x.totalRequests, 0),
      idleRssMb: j.idleRssMb, rssMbMedian: med(r.map((x) => x.rssMbMedian)), rssMbMax: Math.max(...r.map((x) => x.rssMbMax)),
      serverCpuPctMedian: med(r.map((x) => x.serverCpuPctMedian)), serverCpuPctMax: Math.max(...r.map((x) => x.serverCpuPctMax)),
      loadToolCpuPctMedian: med(r.map((x) => x.loadToolCpuPctMedian)), loadToolCpuPctMax: Math.max(...r.map((x) => x.loadToolCpuPctMax)),
      loadToolThreads: r[0].loadToolThreads, loadAvg1mMedian: med(r.map((x) => x.loadAvg1m)),
    });
  }
}
const readJ = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p)) : null);
const out = {
  date: DATE,
  environment: { machine: 'Apple M3, 16 GB, macOS 27.2.1', docker: '29.1.3, 8 CPUs ~8 GB; fw-pg limited to 2 CPUs and 2 GB, postgres:17', node: 'v24.20.0', go: '1.27.5', hyperfine: '2.0.0', autocannon: '9.0.0' },
  cells, coldstart: readJ(`${RAW}/coldstart-summary.json`), codesize: readJ(`${import.meta.dirname}/codesize.json`), claims: readJ(`${import.meta.dirname}/claims.json`),
};
const dest = `${import.meta.dirname}/../../../../results/framework-${DATE}.json`;
fs.mkdirSync(new URL('file://' + dest).pathname.replace(/\/[^/]+$/, ''), { recursive: true });
fs.writeFileSync(dest, JSON.stringify(out, null, 1));
// markdown tables
const names = [...new Set(cells.map((c) => c.config))];
const get = (c, e, n) => cells.find((x) => x.config === c && x.endpoint === e && x.connections === n);
const f0 = (x) => Math.round(x).toLocaleString('en-US'), f1 = (x) => x.toFixed(1);
for (const e of ['health', 'quakes', 'areas']) {
  console.log(`\n#### ${e}\n`);
  console.log('| config | c | req/s median (min-max) | p50 ms | p90 ms | p97.5 ms | p99 ms | errors (conn/timeout/non2xx) | server RSS MB med/max | server CPU % med | load tool CPU % med/max |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const n of names) for (const c of [1, 16, 64, 256]) {
    const x = get(n, e, c); if (!x) continue;
    console.log(`| ${n} | ${c} | ${f0(x.reqPerSec.median)} (${f0(x.reqPerSec.min)}-${f0(x.reqPerSec.max)}) | ${f1(x.latencyMs.p50.median)} | ${f1(x.latencyMs.p90.median)} | ${f1(x.latencyMs.p97_5.median)} | ${f1(x.latencyMs.p99.median)} | ${x.errors}/${x.timeouts}/${x.non2xx} | ${f0(x.rssMbMedian)}/${f0(x.rssMbMax)} | ${f0(x.serverCpuPctMedian)} | ${f0(x.loadToolCpuPctMedian)}/${f0(x.loadToolCpuPctMax)} |`);
  }
}
