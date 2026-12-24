// Outbox worker on MongoDB via Prisma 6.
// env: MODE=naive|claim|raw  BATCH (naive)  LEASE_MS  ONE=1 (one row then exit)  CRASH=before-mark (kill -9 self after a 2xx, before marking delivered)
import { PrismaClient } from '@prisma/client';
import { send } from './lib.mjs';
const { MODE = 'claim', BATCH = '10', LEASE_MS = '2000', ONE, CRASH, URL, SECRET } = process.env;
const p = new PrismaClient();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function deliver(row) {
  const code = await send(URL, SECRET, row.msgId, row.body);
  if (CRASH === 'before-mark') process.kill(process.pid, 'SIGKILL'); // dies after the send, before the status write
  if (code >= 200 && code < 300) await p.outbox.update({ where: { id: row.id }, data: { status: 'delivered' } });
}

// (a) naive: read a batch, send each, mark each. Two workers read the same rows.
async function naive() {
  return p.outbox.findMany({ where: { status: 'pending' }, orderBy: { seq: 'asc' }, take: Number(BATCH) });
}
// (b1) atomic claim with Prisma only: the conditional updateMany is the lock (count 0 = someone else won).
async function claim() {
  const now = Date.now();
  const row = await p.outbox.findFirst({ where: { status: 'pending', lockedUntil: { lte: now } }, orderBy: { seq: 'asc' } });
  if (!row) return [];
  const { count } = await p.outbox.updateMany({
    where: { id: row.id, status: 'pending', lockedUntil: { lte: now } },
    data: { lockedUntil: now + Number(LEASE_MS), attempts: { increment: 1 } },
  });
  return count ? [row] : [];
}
// (b2) atomic claim, one round trip: findAndModify through $runCommandRaw.
async function raw() {
  const now = Date.now();
  const r = await p.$runCommandRaw({
    findAndModify: 'Outbox', query: { status: 'pending', lockedUntil: { $lte: now } }, sort: { seq: 1 },
    update: { $set: { lockedUntil: now + Number(LEASE_MS) }, $inc: { attempts: 1 } }, new: true,
  });
  return r.value ? [{ id: r.value._id.$oid, msgId: r.value.msgId, body: r.value.body }] : [];
}
const next = { naive, claim, raw }[MODE];

while (true) {
  const rows = await next();
  for (const row of rows) await deliver(row);
  if (ONE && rows.length) break;
  if (!rows.length) {
    if (!(await p.outbox.count({ where: { status: 'pending' } }))) break; // nothing left anywhere
    await sleep(20); // rows exist but are leased by another worker
  }
}
await p.$disconnect();
