// Builds results/queue-scheduler-<date>.json from data/*.json. usage: node aggregate.mjs <date>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const D = path.join(ROOT, 'data');
const rd = (f) => JSON.parse(fs.readFileSync(path.join(D, f)));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; };
const mm = (a) => ({ median: med(a), min: Math.min(...a), max: Math.max(...a) });
const bench = rd('bench-raw.json'), kill = rd('kill-raw.json'), misc = rd('misc-raw.json'), sched = rd('sched-raw.json');
const throughput = {};
for (const c of new Set(bench.results.map((r) => r.cand))) {
  const rs = bench.results.filter((r) => r.cand === c && !r.error);
  throughput[c] = {
    runs: rs.length,
    jobsPerSec: mm(rs.map((r) => r.jobsPerSec)),
    latencyMs_p50: mm(rs.map((r) => r.latMs.p50)), latencyMs_p95: mm(rs.map((r) => r.latMs.p95)), latencyMs_p99: mm(rs.map((r) => r.latMs.p99)),
    enqueueMs: mm(rs.map((r) => Math.round(r.enqueueMs))),
    workersRssMB: mm(rs.map((r) => r.workersRssMB)),
    allConsumed: rs.every((r) => r.consumed === r.produced),
    perRun: rs.map((r) => ({ run: r.run, jobsPerSec: r.jobsPerSec, p50: r.latMs.p50, p95: r.latMs.p95, p99: r.latMs.p99, load1minBefore: r.loadBefore })),
  };
}
const killSum = {};
for (const r of kill.results) { (killSum[r.label] ??= []).push(r); }
const out = {
  date: process.argv[2], machine: 'Apple M3, 16 GB, macOS 27.2.1; Docker 29.1.3, 8 CPUs, 7.65 GiB',
  images: { redis: 'redis:7 (7.4.12) sha256:19f8c410eb398a34e767a57c9fd37cb9fb6e8c7b34439db8e8b856d861c10669', nats: 'nats:latest (server 2.15.4) sha256:a12897667ebef56d372cf2d3cc18bdea3491c1af362e641e28668f71e83fe23d' },
  versions: { node: '24.20.0', go: '1.27.5', bullmq: '6.9.0', ioredis: '6.2.0', '@nats-io/jetstream': '3.5.0', croner: '11.2.0', asynq: 'v0.26.0', watermill: 'v1.5.3', 'watermill-redisstream': 'v1.4.5', 'nats.go': 'v1.56.0', gocron: 'v2.23.2', 'gocron-redis-lock': 'v2.2.1', redsync: 'v4.13.0', 'robfig/cron': 'v3.0.1', 'go-redis': 'v9.24.1' },
  throughput, kill: killSum, retryDelayDedup: misc, scheduler: sched,
};
fs.mkdirSync(path.join(ROOT, '../../../results'), { recursive: true });
fs.writeFileSync(path.join(ROOT, '../../../results', `queue-scheduler-${process.argv[2]}.json`), JSON.stringify(out, null, 1));
for (const [c, t] of Object.entries(throughput)) console.log(c, t.runs, JSON.stringify(t.jobsPerSec), JSON.stringify(t.latencyMs_p50), JSON.stringify(t.latencyMs_p95), JSON.stringify(t.latencyMs_p99), JSON.stringify(t.workersRssMB), t.allConsumed, t.perRun.map((r) => r.load1minBefore.split(' ')[1]).join(','));
