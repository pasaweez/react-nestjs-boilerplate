// Shared contract for every TS queue candidate. See ../bench/README.md.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

export const E = process.env;
export const REDIS = E.REDIS_URL ?? 'redis://127.0.0.1:56800';
export const NATS = E.NATS_URL ?? 'nats://127.0.0.1:56801';
export const NS = E.NS ?? 'bench';
export const N = Number(E.N ?? 10000);
export const now = () => performance.timeOrigin + performance.now();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAD = 'x'.repeat(50);
export const payload = (id) => ({ id, t: now(), p: PAD });
export const ids = () =>
  E.MODE === 'kill'
    ? ['k-marker', ...Array.from({ length: 10 }, (_, i) => `k${i}`)]
    : Array.from({ length: N }, (_, i) => `b${i}`);

export function openDb(path = E.DB) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=5000');
  for (let i = 0; i < 20; i++) { try { db.exec('PRAGMA journal_mode=WAL'); break; } catch (e) { if (i === 19) throw e; } }
  db.exec(`CREATE TABLE IF NOT EXISTS attempts(job_id TEXT, pid INT, ts REAL);
           CREATE TABLE IF NOT EXISTS completions(job_id TEXT, pid INT, ts REAL);
           CREATE TABLE IF NOT EXISTS done(job_id TEXT PRIMARY KEY);`);
  return db;
}

// Handler used by every worker. MODE=bench records latency in memory only; MODE=kill uses SQLite.
export function makeHandler() {
  if ((E.MODE ?? 'bench') === 'bench') {
    const lat = [];
    let minEnq = Infinity, maxDone = 0, n = 0, last = 0;
    setInterval(() => { if (n !== last) { last = n; console.log('C ' + n); } }, 100).unref();
    process.on('SIGTERM', () => {
      fs.writeFileSync(E.OUT, JSON.stringify({ n, lat, maxDone, minEnq }));
      process.exit(0);
    });
    return async (j) => {
      const d = now();
      lat.push(d - j.t); n++;
      if (d > maxDone) maxDone = d;
      if (j.t < minEnq) minEnq = j.t;
    };
  }
  const db = openDb();
  const cnt = db.prepare('SELECT count(*) c FROM attempts WHERE job_id=?');
  const att = db.prepare('INSERT INTO attempts VALUES (?,?,?)');
  const comp = db.prepare('INSERT INTO completions VALUES (?,?,?)');
  const done = db.prepare('INSERT OR IGNORE INTO done VALUES (?)');
  return async (j) => {
    const prior = cnt.get(j.id).c;
    att.run(j.id, process.pid, Date.now());
    if (j.id === 'k-marker' && prior === 0) await sleep(5000); // kill window
    comp.run(j.id, process.pid, Date.now());
    done.run(j.id);
  };
}

// Normal single-enqueue API, at most 100 publishes in flight.
export async function produce(enq, list = ids()) {
  let i = 0;
  const t0 = now();
  await Promise.all(Array.from({ length: 100 }, async () => {
    while (i < list.length) await enq(payload(list[i++]));
  }));
  console.log('ENQ_DONE ' + (now() - t0));
}
