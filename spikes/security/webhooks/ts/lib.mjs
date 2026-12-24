// Webhook sender + receiver in TS. Official `standardwebhooks` and a hand-written HMAC version.
import { Webhook } from 'standardwebhooks';
import crypto from 'node:crypto';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';

export const TOLERANCE_S = 300; // hand-written copy of the official constant, for the "same rule" comparison

// ---- hand-written HMAC (spec: base64(HMAC-SHA256(key, "id.ts.payload")), header "v1,<sig>" space separated)
const keyOf = (secret) => Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
export function handSign(secret, id, tsSec, body) {
  const mac = crypto.createHmac('sha256', keyOf(secret));
  mac.update(`${id}.${tsSec}.`); mac.update(body);
  return 'v1,' + mac.digest('base64');
}
export function handVerify(secrets, headers, body, nowSec = Math.floor(Date.now() / 1000)) {
  const id = headers['webhook-id'], ts = headers['webhook-timestamp'], sigs = headers['webhook-signature'];
  if (!id || !ts || !sigs) throw new Error('missing headers');
  if (!/^\d+$/.test(ts)) throw new Error('bad timestamp');
  const t = Number(ts);
  if (nowSec - t > TOLERANCE_S) throw new Error('too old');
  if (t > nowSec + TOLERANCE_S) throw new Error('too new');
  for (const secret of [].concat(secrets)) {
    const exp = Buffer.from(handSign(secret, id, t, body));
    for (const s of sigs.split(' ')) {
      const got = Buffer.from(s);
      if (got.length === exp.length && crypto.timingSafeEqual(got, exp)) return true;
    }
  }
  throw new Error('no matching signature');
}

// ---- official wrappers. Neither official signer emits two signatures: rotation = call sign() per secret and join with a space.
export function officialSign(secrets, id, tsSec, body) {
  return [].concat(secrets).map((s) => new Webhook(s).sign(id, new Date(tsSec * 1000), body)).join(' ');
}
export function officialVerify(secrets, headers, body) {
  let last;
  for (const s of [].concat(secrets)) {
    try { new Webhook(s).verify(body, headers, { jsonParse: false }); return true; } catch (e) { last = e; }
  }
  throw last;
}

export const IMPLS = {
  official: { sign: officialSign, verify: officialVerify },
  hand: { sign: (s, id, ts, body) => [].concat(s).map((x) => handSign(x, id, ts, body)).join(' '), verify: handVerify },
};

// ---- receiver: verify, then (insert webhook-id UNIQUE + side effect) in ONE sqlite transaction.
export function startReceiver({ db: dbPath = ':memory:', secrets, impl = 'official', port = 0, hooks = {} }) {
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS processed(webhook_id TEXT PRIMARY KEY, at INTEGER);
    CREATE TABLE IF NOT EXISTS effects(id INTEGER PRIMARY KEY, webhook_id TEXT, body TEXT);`);
  const stats = { requests: 0, rejected: 0, duplicates: 0, applied: 0 };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      stats.requests++;
      const body = Buffer.concat(chunks);
      try { IMPLS[impl].verify(secrets, req.headers, body); } catch (e) {
        stats.rejected++; res.writeHead(401); return res.end(String(e.message));
      }
      const id = req.headers['webhook-id'];
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('INSERT INTO processed(webhook_id, at) VALUES (?,?)').run(id, Date.now());
        db.prepare('INSERT INTO effects(webhook_id, body) VALUES (?,?)').run(id, body.toString());
        db.exec('COMMIT'); stats.applied++;
      } catch (e) {
        db.exec('ROLLBACK');
        if (/UNIQUE/.test(e.message)) { stats.duplicates++; res.writeHead(200); return res.end('duplicate'); } // 2xx: a non-2xx would make the sender retry forever
        res.writeHead(500); return res.end(e.message);
      }
      if (hooks.afterCommit && hooks.afterCommit(stats)) { res.writeHead(500); return res.end('crash after commit'); }
      res.writeHead(200); res.end('ok');
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({
    url: `http://127.0.0.1:${server.address().port}/hook`, port: server.address().port, db, stats,
    effects: () => db.prepare('SELECT COUNT(*) n FROM effects').get().n,
    close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }),
  })));
}

// ---- sender: DB outbox + polling worker. Each attempt re-signs with a NEW timestamp; webhook-id never changes.
export class Sender {
  constructor({ db = ':memory:', secrets, impl = 'official', backoffMs = [50, 100, 200, 400, 800, 1600], timeoutMs = 2000 }) {
    this.db = new DatabaseSync(db); this.secrets = secrets; this.impl = impl; this.backoff = backoffMs; this.timeout = timeoutMs;
    this.db.exec(`CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY, url TEXT, body TEXT, status TEXT DEFAULT 'pending', attempts INTEGER DEFAULT 0, next_at INTEGER);
      CREATE TABLE IF NOT EXISTS attempts(n INTEGER PRIMARY KEY AUTOINCREMENT, msg_id TEXT, ts INTEGER, code INTEGER);`);
  }
  enqueue(id, url, payload, extraTx) { // enqueue inside the caller's business transaction (outbox pattern)
    this.db.exec('BEGIN IMMEDIATE');
    try { extraTx?.(this.db); this.db.prepare('INSERT INTO outbox(id,url,body,next_at) VALUES (?,?,?,?)').run(id, url, JSON.stringify(payload), 0); this.db.exec('COMMIT'); }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  async tick(now = Date.now()) {
    const due = this.db.prepare("SELECT * FROM outbox WHERE status='pending' AND next_at<=?").all(now);
    for (const m of due) await this.attempt(m);
    return due.length;
  }
  async attempt(m) {
    const ts = Math.floor(Date.now() / 1000);
    const sig = IMPLS[this.impl].sign(this.secrets, m.id, ts, m.body);
    let code = 0;
    try {
      const r = await fetch(m.url, { method: 'POST', body: m.body, redirect: 'manual', signal: AbortSignal.timeout(this.timeout),
        headers: { 'content-type': 'application/json', 'webhook-id': m.id, 'webhook-timestamp': String(ts), 'webhook-signature': sig } });
      code = r.status; await r.arrayBuffer();
    } catch { code = 0; }
    this.db.prepare('INSERT INTO attempts(msg_id,ts,code) VALUES (?,?,?)').run(m.id, ts, code);
    const n = m.attempts + 1;
    if (code >= 200 && code < 300) this.db.prepare("UPDATE outbox SET status='delivered', attempts=? WHERE id=?").run(n, m.id);
    else if (code === 410 || n > this.backoff.length) this.db.prepare("UPDATE outbox SET status='dead', attempts=? WHERE id=?").run(n, m.id);
    else this.db.prepare('UPDATE outbox SET attempts=?, next_at=? WHERE id=?').run(n, Date.now() + this.backoff[n - 1], m.id);
  }
  async drain(maxMs = 15000) { const t0 = Date.now(); while (Date.now() - t0 < maxMs) { await this.tick(); if (!this.db.prepare("SELECT 1 FROM outbox WHERE status='pending'").get()) return; await new Promise((r) => setTimeout(r, 10)); } }
  attemptsOf(id) { return this.db.prepare('SELECT ts,code FROM attempts WHERE msg_id=? ORDER BY n').all(id); }
}
export const newSecret = () => 'whsec_' + crypto.randomBytes(32).toString('base64'); // runtime-generated: nothing secret-looking in git
