import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import * as C from './common.mjs';

const cmd = process.argv[2];
const conn = () => new IORedis(C.REDIS, { maxRetriesPerRequest: null });
const name = C.NS;

if (cmd === 'worker') {
  const h = C.makeHandler();
  const w = new Worker(name, async (job) => h(job.data), { connection: conn(), concurrency: 1 });
  await w.waitUntilReady();
  console.log('READY');
} else if (cmd === 'producer') {
  const q = new Queue(name, { connection: conn(), defaultJobOptions: { removeOnComplete: true } });
  await C.produce((d) => q.add('j', d));
  process.exit(0);
} else if (cmd === 'retry') {
  // [retry:start]
  const q = new Queue(name, { connection: conn() });
  const times = [];
  const w = new Worker(name, async () => { times.push(C.now()); throw new Error('boom'); }, { connection: conn() });
  const t0 = C.now();
  await q.add('r', { id: 'r1' }, { attempts: 4, backoff: { type: 'exponential', delay: 1000 } });
  // [retry:end]
  await C.sleep(12000);
  console.log(JSON.stringify({ attemptsAtMs: times.map((t) => Math.round(t - t0)), counts: await q.getJobCounts('failed', 'wait', 'delayed') }));
  process.exit(0);
} else if (cmd === 'delay') {
  const q = new Queue(name, { connection: conn() });
  const runs = [];
  const w = new Worker(name, async (j) => { runs.push({ id: j.data.id, at: C.now() }); }, { connection: conn() });
  const t0 = C.now();
  // [delay:start]
  const a = await q.add('d', { id: 'd1' }, { delay: 30000, jobId: 'd1' });
  const b = await q.add('d', { id: 'd1' }, { delay: 30000, jobId: 'd1' }); // same jobId: ignored
  // [delay:end]
  await C.sleep(34000);
  console.log(JSON.stringify({ sameJobObject: a.id === b.id, runs: runs.length, firstRunDelayMs: runs[0] ? Math.round(runs[0].at - t0) : null }));
  process.exit(0);
}
