import { connect, headers } from '@nats-io/transport-node';
import { jetstream, jetstreamManager, AckPolicy } from '@nats-io/jetstream';
import * as C from './common.mjs';

const cmd = process.argv[2];
const nc = await connect({ servers: C.NATS });
const jsm = await jetstreamManager(nc);
const js = jetstream(nc);
const ST = C.NS, SUBJ = `${C.NS}.jobs`, SCHED = `${C.NS}.sched`, DUR = 'w';
const ns = (s) => s * 1e9;
const ensure = async (cons = {}, stream = {}) => {
  await jsm.streams.add({ name: ST, subjects: [`${C.NS}.>`], ...stream });
  await jsm.consumers.add(ST, { durable_name: DUR, ack_policy: AckPolicy.Explicit, filter_subject: SUBJ, ...cons });
};

if (cmd === 'worker') {
  const h = C.makeHandler();
  await ensure();
  const c = await js.consumers.get(ST, DUR);
  const msgs = await c.consume({ max_messages: 1 });
  console.log('READY');
  for await (const m of msgs) { await h(m.json()); m.ack(); }
} else if (cmd === 'producer') {
  await ensure();
  await C.produce((d) => js.publish(SUBJ, JSON.stringify(d)));
  process.exit(0);
} else if (cmd === 'retry') {
  // [retry:start]
  await ensure({ max_deliver: 4, backoff: [ns(1), ns(2), ns(4)] });
  // [retry:end]
  const t0 = C.now(), times = [];
  const c = await js.consumers.get(ST, DUR);
  const msgs = await c.consume({ max_messages: 1 });
  // [dlq:start] no built-in DLQ: the server publishes an advisory after max deliveries; we republish it.
  const adv = nc.subscribe(`$JS.EVENT.ADVISORY.CONSUMER.MAX_DELIVERIES.${ST}.${DUR}`);
  let dlq = 0;
  (async () => { for await (const _ of adv) { dlq++; await js.publish(`${C.NS}.dlq`, '{}').catch(() => {}); } })();
  // [dlq:end]
  (async () => { for await (const m of msgs) times.push(C.now()); })(); // never ack = failure
  await js.publish(SUBJ, JSON.stringify({ id: 'r1' }));
  await C.sleep(14000);
  console.log(JSON.stringify({ attemptsAtMs: times.map((t) => Math.round(t - t0)), advisoryCount: dlq }));
  process.exit(0);
} else if (cmd === 'delay') {
  await ensure({}, { allow_msg_schedules: true, allow_msg_ttl: true });
  const c = await js.consumers.get(ST, DUR);
  const msgs = await c.consume({ max_messages: 1 });
  const t0 = C.now(), runs = [];
  (async () => { for await (const m of msgs) { runs.push(C.now()); m.ack(); } })();
  const when = new Date(Date.now() + 30000).toISOString();
  // [delay:start]
  const h = headers();
  h.set('Nats-Schedule', `@at ${when}`); h.set('Nats-Schedule-Target', SUBJ); h.set('Nats-Schedule-TTL', '5m');
  const pa = await js.publish(`${SCHED}.d1`, 'x', { headers: h });
  // [delay:end]
  // [dedup:start]
  const mk = () => { const x = headers(); x.set('Nats-Msg-Id', 'd1'); return x; };
  const a = await js.publish(`${C.NS}.dedup`, 'x', { headers: mk() }).catch((e) => ({ error: String(e) }));
  const b = await js.publish(`${C.NS}.dedup`, 'x', { headers: mk() }).catch((e) => ({ error: String(e) }));
  // [dedup:end]
  await C.sleep(34000);
  console.log(JSON.stringify({ scheduleAck: pa.seq, dedupFirstDuplicate: a.duplicate, dedupSecondDuplicate: b.duplicate, errors: [a.error, b.error], runs: runs.length, firstRunDelayMs: runs[0] ? Math.round(runs[0] - t0) : null }));
  process.exit(0);
}
