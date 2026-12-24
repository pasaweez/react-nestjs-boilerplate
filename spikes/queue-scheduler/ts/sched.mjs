// Scheduler candidates in TS. usage: node sched.mjs <cand> <instance>
import { DatabaseSync } from 'node:sqlite';
import IORedis from 'ioredis';
import { Cron } from 'croner';
import { Queue, Worker } from 'bullmq';
import { connect, headers } from '@nats-io/transport-node';
import { jetstream, jetstreamManager, AckPolicy } from '@nats-io/jetstream';
import * as C from './common.mjs';

const [cand, inst] = process.argv.slice(2);
const db = new DatabaseSync(C.E.SDB);
db.exec('PRAGMA busy_timeout=5000');
for (let i = 0; i < 20; i++) { try { db.exec('PRAGMA journal_mode=WAL'); break; } catch (e) { if (i === 19) throw e; } }
db.exec('CREATE TABLE IF NOT EXISTS ticks(cand TEXT, inst TEXT, ts REAL)');
const ins = db.prepare('INSERT INTO ticks VALUES (?,?,?)');
const rec = () => ins.run(cand, inst, C.now());
const r = new IORedis(C.REDIS);
const SPEC = '*/10 * * * * *';

if (cand === 'croner-nolock') {
  new Cron(SPEC, rec);
} else if (cand === 'croner-lock') {
  new Cron(SPEC, async () => {
    // [lock:start]
    if (await r.set('lock:croner', inst, 'PX', 9000, 'NX')) rec();
    // [lock:end]
  });
} else if (cand === 'bullmq') {
  const connection = () => new IORedis(C.REDIS, { maxRetriesPerRequest: null });
  const q = new Queue('sched-bullmq', { connection: connection() });
  // [sched:start] both instances call it with the same scheduler id
  await q.upsertJobScheduler('tick', { pattern: SPEC }, { name: 'tick', data: {} });
  // [sched:end]
  new Worker('sched-bullmq', async () => rec(), { connection: connection(), concurrency: 1 });
} else if (cand === 'nats-schedule') {
  const nc = await connect({ servers: C.NATS });
  const jsm = await jetstreamManager(nc);
  const js = jetstream(nc);
  await jsm.streams.add({ name: 'SCHED', subjects: ['sched.>'], allow_msg_schedules: true, allow_msg_ttl: true });
  await jsm.consumers.add('SCHED', { durable_name: 'w', ack_policy: AckPolicy.Explicit, filter_subject: 'sched.tick' });
  const h = headers();
  h.set('Nats-Schedule', '@every 10s'); h.set('Nats-Schedule-Target', 'sched.tick'); h.set('Nats-Schedule-TTL', '1m');
  await js.publish('sched.def.tick', 'x', { headers: h }); // both instances publish the same definition
  const c = await js.consumers.get('SCHED', 'w');
  for await (const m of await c.consume({ max_messages: 1 })) { rec(); m.ack(); }
}
console.log('READY', cand, inst);
