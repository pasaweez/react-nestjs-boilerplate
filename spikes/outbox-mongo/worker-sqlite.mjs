// Outbox worker on SQLite (node:sqlite), same table shape as security/webhooks/ts/lib.mjs plus seq + locked_until.
// env: MODE=naive|claim  BATCH  LEASE_MS  DB (file path)
import { DatabaseSync } from 'node:sqlite';
import { send } from './lib.mjs';
const { MODE = 'claim', BATCH = '10', LEASE_MS = '2000', DB, URL, SECRET } = process.env;
const db = new DatabaseSync(DB);
db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pending = () => db.prepare("SELECT COUNT(*) n FROM outbox WHERE status='pending'").get().n;

const naive = () => db.prepare("SELECT * FROM outbox WHERE status='pending' ORDER BY seq LIMIT ?").all(Number(BATCH));
// atomic claim: one statement, SQLite serialises writers, RETURNING gives the row only to the winner.
const claimStmt = db.prepare(`UPDATE outbox SET locked_until=?, attempts=attempts+1
  WHERE id=(SELECT id FROM outbox WHERE status='pending' AND locked_until<=? ORDER BY seq LIMIT 1) RETURNING *`);
const claim = () => { const now = Date.now(); return claimStmt.all(now + Number(LEASE_MS), now); };
const next = { naive, claim }[MODE];

while (true) {
  const rows = next();
  for (const r of rows) {
    const code = await send(URL, SECRET, r.id, r.body);
    if (code >= 200 && code < 300) db.prepare("UPDATE outbox SET status='delivered' WHERE id=?").run(r.id);
  }
  if (!rows.length) { if (!pending()) break; await sleep(20); }
}
