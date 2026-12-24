// Items 5 and 6: two worker processes poll one outbox of 200 events. Count HTTP sends per webhook-id at a count-only receiver.
// Usage: DATABASE_URL=<rs url> node run-race.mjs [runs=5] > out.json
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { startReceiver, newSecret } from './lib.mjs';

const RUNS = Number(process.argv[2] ?? 5), N = 200;
const p = new PrismaClient();
const secret = newSecret();
const run = (file, env) => new Promise((res) => {
  const c = spawn(process.execPath, [file], { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; c.stderr.on('data', (d) => (err += d)); c.on('exit', (code) => res({ code, err: err.slice(-300) }));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const configs = [
  { db: 'mongo', label: 'naive find+update, batch 10', mode: 'naive', batch: 10 },
  { db: 'mongo', label: 'naive find+update, batch 1', mode: 'naive', batch: 1 },
  { db: 'mongo', label: 'claim: Prisma updateMany with status+lease filter', mode: 'claim' },
  { db: 'mongo', label: 'claim: $runCommandRaw findAndModify', mode: 'raw' },
  { db: 'sqlite', label: 'naive select+update, batch 10', mode: 'naive', batch: 10 },
  { db: 'sqlite', label: 'naive select+update, batch 1', mode: 'naive', batch: 1 },
  { db: 'sqlite', label: 'claim: UPDATE ... WHERE id=(SELECT ...) RETURNING', mode: 'claim' },
];
const out = [];
for (const delayMs of [0, 5]) for (const cfg of configs) {
  const runs = [];
  for (let r = 1; r <= RUNS; r++) {
    const rx = await startReceiver({ secret, port: 57411, delayMs });
    const env = { SECRET: secret, URL: rx.url, MODE: cfg.mode, BATCH: String(cfg.batch ?? 1), LEASE_MS: '5000' };
    let file, dbFile;
    if (cfg.db === 'mongo') {
      await p.outbox.deleteMany();
      await p.outbox.createMany({ data: Array.from({ length: N }, (_, i) => ({ msgId: `e${i}`, body: `{"i":${i}}`, seq: i })) });
      file = 'worker-mongo.mjs';
    } else {
      dbFile = `/tmp/ob-race-${process.pid}.db`; for (const s of ['', '-wal', '-shm']) fs.rmSync(dbFile + s, { force: true });
      const db = new DatabaseSync(dbFile);
      db.exec(`PRAGMA journal_mode=WAL; CREATE TABLE outbox(id TEXT PRIMARY KEY, url TEXT, body TEXT, status TEXT DEFAULT 'pending', attempts INTEGER DEFAULT 0, next_at INTEGER DEFAULT 0, seq INTEGER, locked_until INTEGER DEFAULT 0);`);
      const ins = db.prepare("INSERT INTO outbox(id,url,body,seq) VALUES (?,?,?,?)");
      db.exec('BEGIN'); for (let i = 0; i < N; i++) ins.run(`e${i}`, rx.url, `{"i":${i}}`, i); db.exec('COMMIT'); db.close();
      file = 'worker-sqlite.mjs'; env.DB = dbFile;
    }
    const t0 = Date.now();
    const ws = await Promise.all([run(file, env), run(file, env)]);
    const ms = Date.now() - t0;
    await sleep(50);
    const total = [...rx.hits.values()].reduce((a, b) => a + b, 0);
    const delivered = cfg.db === 'mongo' ? await p.outbox.count({ where: { status: 'delivered' } })
      : (() => { const d = new DatabaseSync(dbFile); const n = d.prepare("SELECT COUNT(*) n FROM outbox WHERE status='delivered'").get().n; d.close(); return n; })();
    runs.push({ run: r, total_sends: total, distinct_ids: rx.hits.size, duplicate_sends: total - rx.hits.size, ids_sent_more_than_once: [...rx.hits.values()].filter((v) => v > 1).length,
      delivered, ms, worker_exit: ws.map((w) => w.code), worker_err: ws.map((w) => w.err).filter(Boolean) });
    await rx.close();
    if (dbFile) for (const s of ['', '-wal', '-shm']) fs.rmSync(dbFile + s, { force: true });
  }
  out.push({ receiver_delay_ms: delayMs, ...cfg, events: N, runs });
  console.error(delayMs, cfg.db, cfg.label, runs.map((x) => x.duplicate_sends).join(','));
}
await p.$disconnect();
console.log(JSON.stringify(out, null, 1));
