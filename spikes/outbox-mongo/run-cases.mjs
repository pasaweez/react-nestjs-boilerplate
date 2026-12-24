// Items 1-4. Needs DATABASE_URL (replica set, port 57401) and STANDALONE_URL (port 57402). Usage: node run-cases.mjs [runs=5] > out.json
import { spawn } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { startReceiver, newSecret, send } from './lib.mjs';

const RUNS = Number(process.argv[2] ?? 5);
const p = new PrismaClient();
const secret = newSecret();
const log = (...a) => console.error(...a);

function child(file, env) {
  const c = spawn(process.execPath, [file], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  c.out = ''; c.err = '';
  c.stdout.on('data', (d) => (c.out += d)); c.stderr.on('data', (d) => (c.err += d));
  c.exited = new Promise((r) => c.on('exit', (code, sig) => r({ code, sig })));
  c.waitFor = (marker) => new Promise((res, rej) => {
    const t = setInterval(() => { if (c.out.includes(marker)) { clearInterval(t); res(); } }, 5);
    c.exited.then(() => { clearInterval(t); if (!c.out.includes(marker)) rej(new Error(`exited before ${marker}: ${c.err.slice(-300)}`)); });
  });
  return c;
}
const wipe = async () => { for (const m of ['biz', 'outbox', 'processed', 'effect']) await p[m].deleteMany(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const counts = async (id) => ({
  biz: await p.biz.count({ where: { name: id } }), outbox: await p.outbox.count({ where: { msgId: id } }),
  effects: await p.effect.count({ where: { webhookId: id } }),
});

const results = { case1a: [], case1b: [], case2: [], case3: [], case3b: [] };
for (let run = 1; run <= RUNS; run++) {
  await wipe();
  const rx = await startReceiver({ secret, port: 57410, prisma: p });
  const env = { SECRET: secret, URL: rx.url };

  for (const [key, scenario] of [['case1a', 'in-tx-mid'], ['case1b', 'in-tx']]) { // 1a: killed after biz write, before outbox write; 1b: after both writes, before commit
    const id = `${key}-${run}`;
    const c = child('enqueue.mjs', { SCENARIO: scenario, MSG_ID: id });
    await c.waitFor('IN_TX'); c.kill('SIGKILL'); const ex = await c.exited;
    const now = await counts(id); await sleep(1500); const later = await counts(id);
    results[key].push({ run, exit: ex.sig, right_after_kill: now, after_1500ms: later });
  }

  { // case 2: commit done, killed before any worker ran; a fresh worker process delivers
    const id = `case2-${run}`;
    const c = child('enqueue.mjs', { SCENARIO: 'after-commit', MSG_ID: id });
    await c.waitFor('COMMITTED'); c.kill('SIGKILL'); const ex = await c.exited;
    const before = await counts(id);
    const w = child('worker-mongo.mjs', { ...env, MODE: 'claim', ONE: '1' }); const wex = await w.exited;
    const after = await counts(id);
    results.case2.push({ run, enqueuer_exit: ex.sig, after_kill: before, worker_exit: wex.code, hits: rx.hits.get(id) ?? 0, after_worker: after, status: (await p.outbox.findFirst({ where: { msgId: id } }))?.status });
  }

  { // case 3: worker is kill -9'd by itself right after the 2xx, before "mark delivered"; a fresh worker resends after the lease
    const id = `case3-${run}`;
    await p.biz.create({ data: { name: id } });
    await p.outbox.create({ data: { msgId: id, body: JSON.stringify({ n: id }), seq: 1 } });
    const w1 = child('worker-mongo.mjs', { ...env, MODE: 'claim', ONE: '1', CRASH: 'before-mark', LEASE_MS: '1500' }); const e1 = await w1.exited;
    const mid = { hits: rx.hits.get(id) ?? 0, effects: (await counts(id)).effects, status: (await p.outbox.findFirst({ where: { msgId: id } })).status };
    const t0 = Date.now();
    const w2 = child('worker-mongo.mjs', { ...env, MODE: 'claim', ONE: '1', LEASE_MS: '1500' }); await w2.exited;
    results.case3.push({ run, worker1_signal: e1.sig, after_crash: mid, resend_after_ms: Date.now() - t0, hits: rx.hits.get(id), effects: (await counts(id)).effects,
      receiver_duplicates_answered_2xx: rx.stats.duplicates, status: (await p.outbox.findFirst({ where: { msgId: id } })).status });
  }

  { // case 3b: same webhook-id, 10 concurrent requests, receiver on Mongo (unique index + tx)
    const id = `case3b-${run}`;
    const before = { ...rx.stats };
    const codes = await Promise.all(Array.from({ length: 10 }, () => send(rx.url, secret, id, '{"x":1}')));
    results.case3b.push({ run, codes: [...new Set(codes)], effects: (await counts(id)).effects, processed_rows: await p.processed.count({ where: { webhookId: id } }),
      duplicates: rx.stats.duplicates - before.duplicates, write_conflict_retries: rx.stats.writeConflictRetries - before.writeConflictRetries, errors: rx.stats.errors });
  }
  await rx.close();
  log('run', run, 'done');
}

// item 4: standalone mongod
const sa = new PrismaClient({ datasourceUrl: process.env.STANDALONE_URL });
const grab = async (fn) => { try { await fn(); return { ok: true }; } catch (e) { return { ok: false, name: e.name, code: e.code, message: e.message, meta: e.meta }; } };
const standalone = [];
for (let i = 0; i < Math.max(RUNS, 3); i++) {
  standalone.push({
    run: i + 1,
    single_create: await grab(() => sa.biz.create({ data: { name: `sa-${i}` } })),
    interactive_tx: await grab(() => sa.$transaction(async (tx) => { await tx.biz.create({ data: { name: `sa-tx-${i}` } }); await tx.outbox.create({ data: { msgId: `sa-${i}`, body: '{}' } }); })),
    batch_tx: await grab(() => sa.$transaction([sa.biz.create({ data: { name: `sa-b-${i}` } }), sa.outbox.create({ data: { msgId: `sa-b-${i}`, body: '{}' } })])),
  });
}
const left = { biz: await sa.biz.count().catch((e) => e.code), outbox: await sa.outbox.count().catch((e) => e.code) };
const rawTx = await grab(async () => { const r = await sa.$runCommandRaw({ insert: 'Biz', documents: [{ name: 'raw' }], lsid: { id: { $uuid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' } }, txnNumber: 1, startTransaction: true, autocommit: false }); if (r.ok !== 1) throw new Error(JSON.stringify(r)); });
await sa.$disconnect(); await p.$disconnect();
console.log(JSON.stringify({ results, standalone, standalone_docs_left: left, standalone_raw_tx_command: rawTx }, null, 1));
