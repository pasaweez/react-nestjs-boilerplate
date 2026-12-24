// Plain Redis Streams consumer group with ioredis. Everything not in XADD/XREADGROUP/XACK is hand-written.
import IORedis from 'ioredis';
import * as C from './common.mjs';

const cmd = process.argv[2];
const r = new IORedis(C.REDIS);
const S = `${C.NS}:s`, G = 'g', DLQ = `${C.NS}:dlq`, Z = `${C.NS}:delayed`;
const me = `c-${process.pid}`;
const group = async () => { try { await r.xgroup('CREATE', S, G, '$', 'MKSTREAM'); } catch (e) { if (!/BUSYGROUP/.test(e.message)) throw e; } };

if (cmd === 'worker') {
  const h = C.makeHandler();
  await group();
  console.log('READY');
  let lastClaim = 0;
  for (;;) {
    // [reclaim:start]
    if (C.E.RECLAIM === '1' && Date.now() - lastClaim > 5000) {
      lastClaim = Date.now();
      const [, claimed] = await r.xautoclaim(S, G, me, 30000, '0-0', 'COUNT', 10);
      for (const [id, f] of claimed) { await h(JSON.parse(f[1])); await r.xack(S, G, id); }
    }
    // [reclaim:end]
    const res = await r.xreadgroup('GROUP', G, me, 'COUNT', 1, 'BLOCK', 1000, 'STREAMS', S, '>');
    if (!res) continue;
    const [id, f] = res[0][1][0];
    await h(JSON.parse(f[1]));
    await r.xack(S, G, id);
  }
} else if (cmd === 'producer') {
  await C.produce((d) => r.xadd(S, '*', 'd', JSON.stringify(d)));
  process.exit(0);
} else if (cmd === 'retry') {
  // Hand-written retry with exponential backoff and a dead-letter stream.
  await group();
  const t0 = C.now(), times = [];
  // [retry:start]
  const MAX = 4;
  const fail = async (m) => {
    if (m.n >= MAX) return r.xadd(DLQ, '*', 'd', JSON.stringify(m)); // dead letter
    await r.zadd(Z, Date.now() + 1000 * 2 ** (m.n - 1), JSON.stringify({ ...m, n: m.n + 1 })); // backoff
  };
  // [retry:end]
  // [delay:start]
  const pump = async () => { // delayed -> stream; ZREM winner enqueues, so 2 pollers do not double-enqueue
    for (const z of await r.zrangebyscore(Z, 0, Date.now())) if (await r.zrem(Z, z)) await r.xadd(S, '*', 'd', z);
  };
  // [delay:end]
  setInterval(pump, 200);
  await r.xadd(S, '*', 'd', JSON.stringify({ id: 'r1', n: 1 }));
  const end = Date.now() + 12000;
  while (Date.now() < end) {
    const res = await r.xreadgroup('GROUP', G, me, 'COUNT', 1, 'BLOCK', 500, 'STREAMS', S, '>');
    if (!res) continue;
    const [id, f] = res[0][1][0];
    times.push(C.now()); await fail(JSON.parse(f[1])); await r.xack(S, G, id);
  }
  console.log(JSON.stringify({ attemptsAtMs: times.map((t) => Math.round(t - t0)), dlqLen: await r.xlen(DLQ) }));
  process.exit(0);
} else if (cmd === 'delay') {
  await group();
  const t0 = C.now(); const runs = [];
  // [delay:start]
  const enqueueDelayed = async (m, ms) => { // [dedup:start]
    if (!(await r.set(`${C.NS}:dedup:${m.id}`, 1, 'EX', 3600, 'NX'))) return false; // [dedup:end]
    await r.zadd(Z, Date.now() + ms, JSON.stringify(m)); return true;
  };
  const pump = async () => {
    for (const z of await r.zrangebyscore(Z, 0, Date.now())) if (await r.zrem(Z, z)) await r.xadd(S, '*', 'd', z);
  };
  setInterval(pump, 200);
  // [delay:end]
  const a = await enqueueDelayed({ id: 'd1' }, 30000);
  const b = await enqueueDelayed({ id: 'd1' }, 30000);
  const end = Date.now() + 34000;
  while (Date.now() < end) {
    const res = await r.xreadgroup('GROUP', G, me, 'COUNT', 1, 'BLOCK', 500, 'STREAMS', S, '>');
    if (!res) continue;
    runs.push(C.now()); await r.xack(S, G, res[0][1][0][0]);
  }
  console.log(JSON.stringify({ firstEnqueued: a, secondEnqueued: b, runs: runs.length, firstRunDelayMs: runs[0] ? Math.round(runs[0] - t0) : null }));
  process.exit(0);
}
