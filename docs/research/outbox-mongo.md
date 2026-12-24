# Outbox crash injection and multi-worker claim on MongoDB (Prisma 6) vs SQLite

Written 2026-12-20. Evidence only; picks are fixed by the owner (NestJS, Prisma 6 for Mongo services, `standardwebhooks`, transactional outbox, receiver dedup on `webhook-id`). Repeats the 3 crash cases of `docs/research/security.md` section 3.3 on MongoDB. Spike: `spikes/outbox-mongo/` (README has the rerun commands). Raw numbers: `results/outbox-mongo.json`.

## 1. Versions and setup

| Item | Version |
|---|---|
| Node | v24.20.0 |
| Prisma / `@prisma/client` | 6.19.3 (`prisma-client-js`, provider `mongodb`) |
| `standardwebhooks` | 1.4.2 |
| MongoDB | `mongo:8` image, mongod v8.3.18. Container `ob-mongo-rs` (port 57401, `--replSet rs0`, single node, 2 CPU, 2 GB) and `ob-mongo-sa` (port 57402, standalone, 1 CPU, 1 GB) |
| SQLite | `node:sqlite` bundled with Node 24.20.0, WAL mode, `busy_timeout=5000` |

Mac shared with other agents; timings are noisy, counts are not.

## 2. Method

- Models (`prisma/schema.prisma`): `Biz`, `Outbox` (`msgId` unique, `status`, `lockedUntil` epoch ms, `seq`, `attempts`), `Processed` (`webhookId` unique), `Effect`. Indexes created with `prisma db push`.
- Sender enqueues `Biz` + `Outbox` in one interactive `prisma.$transaction`. A separate worker process polls, signs with `standardwebhooks` (new timestamp each attempt, same `webhook-id` = `msgId`), POSTs, then marks `delivered`.
- Receiver verifies the signature, then in one `$transaction` inserts `Processed(webhookId)` (unique index) and `Effect`. Prisma `P2002` = already processed, answer 200. Prisma `P2034` (write conflict between two concurrent Mongo transactions) = retry the transaction (up to 8 times).
- Crashes are real: cases 1 and 2 are `kill -9` from the parent on a printed marker; case 3 is the worker calling `process.kill(process.pid, 'SIGKILL')` right after it got the 2xx and before the status write (an external kill cannot hit that exact line). All crash cases use separate OS processes. 5 runs each.
- Claim uses a lease: `lockedUntil` is set to now + lease (1.5 s in case 3, 5 s in the race). A row stays `pending` until delivered, so a worker that dies leaves a row that becomes claimable again when the lease ends.
- Race: two worker processes, 200 events, a count-only receiver counts HTTP requests per `webhook-id`. Duplicate sends = total requests minus 200 (every id is sent at least once; all 200 ended `delivered` in every run). Run with receiver delay 0 ms and 5 ms, 5 runs per cell. Naive = `findMany(pending, take BATCH)` then send and update each (batch 10, and batch 1); claim = one row at a time.
- Run time in the JSON includes the start of two Node processes and Prisma; it is not a throughput benchmark.

## 3. Results

### 3.1 Crash cases on MongoDB (replica set, 5 runs each, all 5 gave the same result)

| # | Crash point | Observed | Same as SQLite (security.md 3.3) |
|---|---|---|---|
| 1a | `kill -9` after `biz` write, before `outbox` write, inside the tx | biz 0, outbox 0 (right after the kill and 1.5 s later) | yes |
| 1b | `kill -9` after both writes, before commit | biz 0, outbox 0 | yes |
| 2 | `kill -9` after commit, before any worker ran | biz 1, outbox 1 survive; a fresh worker process sent it once: 1 send, 1 side effect, status `delivered` | yes |
| 3 | `kill -9` after the 2xx, before "mark delivered" | row still `pending`, 1 send, 1 side effect; fresh worker resent after the lease ended (1448 to 1508 ms with a 1500 ms lease): 2 sends, receiver kept 1 side effect (1 duplicate answered 200) | yes |
| 3b | Same `webhook-id`, 10 concurrent requests at the Mongo receiver | all 200, 1 `Effect`, 1 `Processed` row, 9 duplicates answered; 8 to 19 `P2034` write-conflict retries per run | SQLite: 1 side effect (security.md 3.2) |

Note on 3b: two concurrent Mongo transactions that insert the same unique key do not always fail with `P2002`; they often fail with a write conflict (`P2034`) first. The receiver must retry on `P2034`, then the retry hits `P2002`. Without that retry it would answer 500 and the sender would resend. Message text of `P2034` was not recorded (only the code).

### 3.2 Standalone mongod vs single-node replica set (item 4)

Same code, 5 runs each, standalone container `ob-mongo-sa`. All three forms failed, every run, and left 0 documents:

- Single `prisma.biz.create(...)` (no `$transaction` at all), interactive `$transaction(async tx => ...)`, and batch `$transaction([...])` all throw `PrismaClientKnownRequestError`, code `P2031`:

```
Invalid `prisma.biz.create()` invocation:

Prisma needs to perform transactions, which requires your MongoDB server to be run as a replica set. https://pris.ly/d/mongodb-replica-set
```

- So with Prisma 6.19.3 a standalone mongod rejects every write, not only explicit transactions. `prisma db push` (index creation) worked on standalone.
- `$runCommandRaw({ insert, txnNumber, startTransaction, autocommit:false })` on standalone gives the same `P2031` text: Prisma checks before sending. On the replica set the same raw command was accepted once per session (`ok: 1`); my reuse of the same transaction number then failed with `Error code 117 (ConflictingOperationInProgress): Only servers in a sharded cluster can start a new transaction at the active transaction number` (my test script's fault, not a finding).
- The server's own standalone error was not captured through Prisma. `mongosh` on standalone, `startSession()` then `insertOne` fails client side with: `This MongoDB deployment does not support retryable writes. Please add retryWrites=false to your connection string.` (3 of 3 tries; with `retryWrites=false` in the URL it still printed the same text, so I could not reach the server's transaction error through mongosh).

### 3.3 Two workers, 200 events: duplicate sends (items 5 and 6)

5 runs per cell; the cell shows the per-run duplicate sends. All 200 events were delivered and the receiver saw all 200 ids in every run.

| DB | Variant | Receiver 0 ms | Receiver 5 ms |
|---|---|---|---|
| Mongo | (a) naive find+update, batch 10 | 184, 185, 185, 188, 187 | 189, 190, 190, 190, 188 |
| Mongo | (a) naive find+update, batch 1 | 167, 158, 162, 143, 154 | 180, 182, 184, 176, 186 |
| Mongo | (b1) claim, Prisma `updateMany` with status and lease filter | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 |
| Mongo | (b2) claim, `$runCommandRaw` `findAndModify` | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 |
| SQLite | (a) naive select+update, batch 10 | 189, 199, 194, 196, 195 | 200, 199, 197, 196, 200 |
| SQLite | (a) naive select+update, batch 1 | 192, 176, 191, 186, 195 | 197, 198, 197, 198, 197 |
| SQLite | (b) claim, `UPDATE ... WHERE id=(SELECT ...) RETURNING` | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 |

Why naive duplicates almost every event: both workers read the same oldest pending rows and the "mark delivered" write comes after the send, so the other worker is already sending the same row. Batch 1 is not safe either: the read-send-mark window is the whole HTTP round trip. With 200 events and 2 workers the worst case is about 200 duplicates; SQLite hit 199 to 200.

### 3.4 Minimal claim code

Mongo, Prisma only (shortest that gave 0 duplicates; 9 lines):

```js
const now = Date.now();
const row = await p.outbox.findFirst({ where: { status: 'pending', lockedUntil: { lte: now } }, orderBy: { seq: 'asc' } });
if (!row) return;
const { count } = await p.outbox.updateMany({
  where: { id: row.id, status: 'pending', lockedUntil: { lte: now } },
  data: { lockedUntil: now + LEASE_MS, attempts: { increment: 1 } },
});
if (!count) return; // another worker won the race; loop again
// send(row) ... then p.outbox.update({ where: { id: row.id }, data: { status: 'delivered' } })
```

Mongo, one round trip (also 0 duplicates; returns the row, so no second query, but untyped `_id.$oid` and raw collection name):

```js
const r = await p.$runCommandRaw({ findAndModify: 'Outbox', query: { status: 'pending', lockedUntil: { $lte: now } }, sort: { seq: 1 },
  update: { $set: { lockedUntil: now + LEASE_MS }, $inc: { attempts: 1 } }, new: true });
const row = r.value; // null when nothing is claimable
```

SQLite (`node:sqlite`), one statement:

```js
db.prepare(`UPDATE outbox SET locked_until=?, attempts=attempts+1
  WHERE id=(SELECT id FROM outbox WHERE status='pending' AND locked_until<=? ORDER BY seq LIMIT 1) RETURNING *`).all(now + LEASE_MS, now);
```

Both Mongo variants and the SQLite one gave 0 duplicates in 30 of 30 runs (3 claim variants x 2 receiver delays x 5 runs). The `updateMany` version is the shortest that stays inside Prisma's typed API; the raw version saves one query per row.

## 4. Data favors

- Q1 (crash inside tx): outbox on Mongo via Prisma 6 `$transaction` is atomic: business 0, outbox 0 in 10 of 10 kills (two kill points).
- Q2 (crash after commit): the row survives and a fresh worker delivers it once, 5 of 5.
- Q3 (crash after send): resend happens after the lease; receiver unique index + tx keeps 1 side effect, 5 of 5, and 10 concurrent same-id requests also gave 1 side effect. The receiver must retry on `P2034`.
- Q4: standalone mongod fails with `P2031` for every write through Prisma 6.19.3; a single-node replica set is required even for dev and tests.
- Q5/Q6: naive polling duplicates 143 to 200 of 200 sends on both DBs; an atomic conditional claim gave 0 on both. For Mongo, data favors the Prisma `updateMany` claim (shortest typed code, 0 duplicates); no difference found between it and `findAndModify` in duplicates.

## 5. Not tested

- More than 2 workers; claims under a lease shorter than the send time (a slow send past the lease would produce a duplicate by design; dedup on the receiver covers it).
- Killing mongod itself, replica-set failover during a transaction, a crash exactly during the commit acknowledgement.
- Throughput and latency (run times in the JSON include process start).
- Server-side standalone transaction error without Prisma's pre-check (needs the native driver; not installed).
- `P2034` message text; transaction retry limits beyond 8 tries; Prisma 7 and 8, other Mongo versions, sharded clusters.
- SQLite crash cases (already in security.md 3.3), SQLite with more than 2 writers, backoff and dead-letter handling on Mongo.
- Mongo pre-claim variant with `status: 'sending'` instead of a lease (would leave rows stuck after a crash without a reaper).
