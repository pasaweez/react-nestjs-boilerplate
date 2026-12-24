import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { IMPLS, Sender, startReceiver, newSecret } from './lib.mjs';

const GO = new URL('../go/xwh-go', import.meta.url).pathname;
const now = () => Math.floor(Date.now() / 1000);
const hdr = (impl, secrets, id, ts, body) => ({ 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': IMPLS[impl].sign(secrets, id, ts, Buffer.from(body)) });
const post = (url, headers, body) => fetch(url, { method: 'POST', headers, body });
const results = {};

for (const impl of ['official', 'hand']) {
  test(`[ts-${impl}] bad signature, wrong secret, tampered body, old/new timestamp`, async () => {
    const secret = newSecret(), body = '{"type":"quake.alert","data":{"id":"q1"}}';
    const rx = await startReceiver({ secrets: [secret], impl });
    try {
      const h = hdr(impl, [secret], 'msg_1', now(), body);
      assert.equal((await post(rx.url, h, body)).status, 200);
      const flip = { ...h, 'webhook-id': 'msg_2', 'webhook-signature': h['webhook-signature'].replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')) };
      assert.equal((await post(rx.url, flip, body)).status, 401);
      assert.equal((await post(rx.url, hdr(impl, [newSecret()], 'msg_3', now(), body), body)).status, 401);
      assert.equal((await post(rx.url, { ...hdr(impl, [secret], 'msg_4', now(), body) }, body + ' ')).status, 401);
      assert.equal((await post(rx.url, hdr(impl, [secret], 'msg_5', now() - 301, body), body)).status, 401, 'now-301s rejected');
      assert.equal((await post(rx.url, hdr(impl, [secret], 'msg_6', now() - 295, body), body)).status, 200, 'now-295s accepted');
      assert.equal((await post(rx.url, hdr(impl, [secret], 'msg_7', now() + 301, body), body)).status, 401, 'now+301s rejected');
      assert.equal((await post(rx.url, { 'webhook-id': 'msg_8' }, body)).status, 401, 'missing headers');
      assert.equal(rx.effects(), 2); // msg_1 and msg_6 only
    } finally { await rx.close(); }
  });

  test(`[ts-${impl}] replayed webhook-id: exactly one side effect (sequential and 10 concurrent)`, async () => {
    const secret = newSecret(), body = '{"x":1}';
    const rx = await startReceiver({ secrets: [secret], impl });
    try {
      const h = hdr(impl, [secret], 'msg_dup', now(), body);
      for (let i = 0; i < 3; i++) assert.equal((await post(rx.url, h, body)).status, 200);
      const h2 = hdr(impl, [secret], 'msg_dup2', now(), body);
      const rs = await Promise.all(Array.from({ length: 10 }, () => post(rx.url, h2, body)));
      assert.ok(rs.every((r) => r.status === 200));
      assert.equal(rx.effects(), 2);
      assert.equal(rx.stats.duplicates, 2 + 9);
    } finally { await rx.close(); }
  });

  test(`[ts-${impl}] rotation: two secrets valid, per spec`, async () => {
    const oldS = newSecret(), newS = newSecret(), body = '{"r":1}';
    const h = hdr(impl, [newS, oldS], 'msg_rot', now(), body); // producer signs with both
    assert.equal(h['webhook-signature'].split(' ').length, 2);
    assert.ok(IMPLS[impl].verify([newS], h, Buffer.from(body)));
    assert.ok(IMPLS[impl].verify([oldS], h, Buffer.from(body)));
    const h2 = hdr(impl, [newS], 'msg_rot2', now(), body); // after the window: new only
    assert.ok(IMPLS[impl].verify([newS, oldS], h2, Buffer.from(body)));
    assert.throws(() => IMPLS[impl].verify([oldS], h2, Buffer.from(body)));
  });

  test(`[ts-${impl}] receiver down then up: sender retries with backoff, delivers once, id stable, timestamp re-signed`, async () => {
    const secret = newSecret(), body = JSON.stringify({ type: 'quake.alert', data: { id: 'q9' } });
    const probe = await startReceiver({ secrets: [secret], impl }); const port = probe.port; await probe.close(); // reserve a free port, receiver is DOWN
    const sender = new Sender({ secrets: [secret], impl, backoffMs: [400, 800, 1600, 1600, 1600, 1600] });
    sender.enqueue('msg_down', `http://127.0.0.1:${port}/hook`, JSON.parse(body));
    const t0 = Date.now(); let rx;
    setTimeout(async () => { rx = await startReceiver({ secrets: [secret], impl, port }); }, 2300); // comes back after 2.3 s
    await sender.drain(20000);
    const at = sender.attemptsOf('msg_down');
    try {
      assert.ok(at.length >= 3, 'retried');
      assert.deepEqual(at.slice(0, -1).map((a) => a.code), Array(at.length - 1).fill(0), 'failed attempts were connection errors');
      assert.equal(at.at(-1).code, 200);
      assert.equal(new Set(at.map((a) => a.ts)).size > 1, true, 'timestamp changes between attempts');
      assert.equal(rx.effects(), 1);
      results[`ts-${impl}-down-up`] = { attempts: at.length, delivered_ms: Date.now() - t0, effects: rx.effects() };
    } finally { await rx.close(); }
  });

  test(`[ts-${impl}] receiver processed then answered 500: sender retries, still one side effect`, async () => {
    const secret = newSecret();
    const rx = await startReceiver({ secrets: [secret], impl, hooks: { afterCommit: (s) => s.applied === 1 } });
    const sender = new Sender({ secrets: [secret], impl, backoffMs: [50, 100, 200] });
    try {
      sender.enqueue('msg_500', rx.url, { a: 1 }); await sender.drain(5000);
      assert.deepEqual(sender.attemptsOf('msg_500').map((a) => a.code), [500, 200]);
      assert.equal(rx.effects(), 1); assert.equal(rx.stats.duplicates, 1);
    } finally { await rx.close(); }
  });
}

test('410 Gone disables delivery; non-2xx 3xx not followed', async () => {
  const http = await import('node:http');
  const srv = http.createServer((q, r) => { r.writeHead(q.url === '/gone' ? 410 : 302, { location: '/x' }); r.end(); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const p = srv.address().port, s = new Sender({ secrets: [newSecret()], backoffMs: [10, 10, 10] });
  s.enqueue('g', `http://127.0.0.1:${p}/gone`, {}); s.enqueue('r', `http://127.0.0.1:${p}/redir`, {});
  await s.tick();
  assert.equal(s.db.prepare("SELECT status FROM outbox WHERE id='g'").get().status, 'dead');
  assert.deepEqual(s.attemptsOf('r').map((a) => a.code), [302]);
  assert.equal(s.db.prepare("SELECT status FROM outbox WHERE id='r'").get().status, 'pending');
  srv.closeAllConnections(); srv.close();
});

test('outbox vs dual-write: crash injection (lost / duplicated deliveries)', async () => {
  const secret = newSecret();
  const rx = await startReceiver({ secrets: [secret] });
  const table = {};
  try {
    // A) outbox: business row + outbox row in one tx; crash INSIDE the tx -> neither exists (atomic, nothing lost, nothing orphaned)
    let s = new Sender({ secrets: [secret] }); s.db.exec('CREATE TABLE biz(id TEXT)');
    assert.throws(() => s.enqueue('A1', rx.url, {}, (db) => { db.prepare('INSERT INTO biz VALUES (?)').run('A1'); throw new Error('crash'); }));
    table['outbox: crash inside tx'] = { business_rows: s.db.prepare('SELECT COUNT(*) n FROM biz').get().n, outbox_rows: s.db.prepare('SELECT COUNT(*) n FROM outbox').get().n };
    // B) outbox: commit done, process dies before the worker runs -> row survives; a fresh worker on the same DB file delivers
    const f = `/tmp/sec-outbox-${process.pid}.db`;
    s = new Sender({ db: f, secrets: [secret] }); s.enqueue('B1', rx.url, { b: 1 });
    s = new Sender({ db: f, secrets: [secret] }); await s.drain(3000); // "restart"
    table['outbox: crash after commit, before send'] = { effects_for_B1: rx.db.prepare("SELECT COUNT(*) n FROM effects WHERE webhook_id='B1'").get().n };
    // C) dual write (business commit, then publish to queue/HTTP): crash between the two -> event lost
    const biz = new DatabaseSync(':memory:'); biz.exec('CREATE TABLE biz(id TEXT)'); biz.prepare('INSERT INTO biz VALUES (?)').run('C1');
    // process dies here; nothing was enqueued anywhere
    table['dual-write: crash between commit and enqueue'] = { business_rows: 1, effects_for_C1: rx.db.prepare("SELECT COUNT(*) n FROM effects WHERE webhook_id='C1'").get().n, note: 'event lost, no record anywhere that it was owed' };
    // D) crash after the HTTP send but before marking delivered -> resend; receiver dedups
    s = new Sender({ secrets: [secret] }); s.enqueue('D1', rx.url, { d: 1 });
    const m = s.db.prepare("SELECT * FROM outbox WHERE id='D1'").get();
    await s.attempt(m); s.db.exec("UPDATE outbox SET status='pending', attempts=0 WHERE id='D1'"); // simulate "mark delivered" lost
    await s.drain(3000);
    table['outbox: crash after send, before mark delivered'] = { sends: s.attemptsOf('D1').length, effects_for_D1: rx.db.prepare("SELECT COUNT(*) n FROM effects WHERE webhook_id='D1'").get().n };
    assert.deepEqual(table['outbox: crash inside tx'], { business_rows: 0, outbox_rows: 0 });
    assert.equal(table['outbox: crash after commit, before send'].effects_for_B1, 1);
    assert.equal(table['dual-write: crash between commit and enqueue'].effects_for_C1, 0);
    assert.deepEqual(table['outbox: crash after send, before mark delivered'], { sends: 2, effects_for_D1: 1 });
    results['crash-injection'] = table;
  } finally { await rx.close(); }
});

// ---- cross-language: every signer x every verifier across the 2 languages
test('cross-verify matrix: ts/go x official/hand signers against ts/go x official/hand verifiers', () => {
  const secret = newSecret(), body = '{"type":"quake.alert","timestamp":"2026-12-19T10:00:00Z","data":{"id":"q1","mag":5.1,"place":"Tōkyō ✓"}}';
  const id = 'msg_cross', ts = now();
  const run = (lang, cmd, input) => lang === 'ts'
    ? spawnSync('node', [new URL('./xwh.mjs', import.meta.url).pathname, cmd], { input: JSON.stringify(input), encoding: 'utf8' })
    : spawnSync(GO, [cmd], { input: JSON.stringify(input), encoding: 'utf8' });
  const matrix = {}; let ok = 0, n = 0;
  for (const sl of ['ts', 'go']) for (const si of ['official', 'hand']) {
    const sig = run(sl, 'sign', { impl: si, secrets: [secret], id, ts, body });
    assert.equal(sig.status, 0, sig.stderr);
    for (const vl of ['ts', 'go']) for (const vi of ['official', 'hand']) {
      const headers = { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': sig.stdout };
      const good = run(vl, 'verify', { impl: vi, secrets: [secret], headers, body });
      const bad = run(vl, 'verify', { impl: vi, secrets: [secret], headers, body: body.replace('5.1', '9.9') });
      n++; if (good.status === 0 && bad.status === 1) ok++;
      matrix[`${sl}-${si} -> ${vl}-${vi}`] = good.status === 0 && bad.status === 1 ? 'ok' : `FAIL good=${good.status} bad=${bad.status} ${good.stderr}`;
    }
  }
  // all four signatures for the same inputs must be byte-identical
  const sigs = new Set(['ts', 'go'].flatMap((l) => ['official', 'hand'].map((i) => run(l, 'sign', { impl: i, secrets: [secret], id, ts, body }).stdout)));
  results['cross-verify'] = { pairs: n, ok, identical_signatures_across_4_signers: sigs.size === 1, matrix };
  assert.equal(ok, n); assert.equal(sigs.size, 1);
});

test.after(async () => {
  const fs = await import('node:fs');
  fs.writeFileSync(new URL('../results-ts.json', import.meta.url), JSON.stringify(results, null, 2));
});
