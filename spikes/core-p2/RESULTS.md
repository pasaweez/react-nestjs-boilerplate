# core-p2: SQLite transaction isolation, outbox claim, hand-off

Throwaway prototype, run 2026-12-22 on this Mac. Code in `app/`, raw output in `logs/`.

Versions: Node 24.20.0, pnpm 11.25.0, prisma / @prisma/client 7.10.1, @prisma/adapter-better-sqlite3 7.10.1 ("base") and 7.11.0-dev.18 ("fix"), @prisma/adapter-libsql 7.10.1, bullmq 5.81.6 (6.9.0 exists, not tested), Redis 7.4.12.
**The adapter runs on better-sqlite3 12.11.1** (its dependency is `^12.6.0`). The root `package.json` also has better-sqlite3 13.2.0, used only by test scripts. P1 recorded 13.2.0; its adapter also used 12.x (inferred from the same dependency range).

Variants: `base` adapter 7.10.1; `mutex` = base + our wrapper (`app/lib.ts`, one FIFO lock for every adapter query and transaction); `fix` = adapter 7.11.0-dev.18; `libsql`.

## Data favors

- **Q1:** keep `@prisma/adapter-better-sqlite3` 7.10.1 and add our own guard with four parts. (1) One FIFO lock for every adapter query and transaction. (2) A write lock as the first statement of each transaction. (3) `ROLLBACK` when `COMMIT` fails. (4) An AsyncLocalStorage "outer client inside a transaction" error, **as a Prisma client extension**, not in the adapter.
- **On 7.11.0 (when released):** drop only part 1. Keep 2 (PR #30701 does not fix the 20% failures), 4, and 3 until #29933 is fixed (on 7.11 this is inferred, not tested).
- **Q2b:** read-then-write transactions need the write lock at the start. Without it about 1 in 5 failed with two processes.
- **Q2c:** job id dedup covers only while the job still exists. The events unique key (`eventKey`, `endpointId`) is required.

## Q1. Isolation

`node q1.ts <variant>` (`logs/q1.log`, `logs/q1-fix.log`). 500 outside writes are released by the failing transaction's BEGIN. `overlap` = outer adapter calls that arrived while it was open. Each cell: overlap / reported OK / surviving.

| variant | interactive rollback | failing nested write | failing batch `$transaction([...])` | 2000 inserts, sequential ms | concurrent ms |
|---|---|---|---|---|---|
| base 7.10.1 | 500 / 500 / **0** | 33 / 500 / **471** | 500 / 500 / **0** | 247, 190, 214 | 199, 194, 186 |
| mutex | 500 / 500 / 500 | 33 / 500 / 500 | 500 / 500 / 500 | 175, 204, 172 | 182, 185, 179 |
| fix 7.11.0-dev.18 | 500 / 500 / 500 | 40 / 500 / 500 | 500 / 500 / 500 | 183, 180, 174 | 186, 186, 176 |
| libsql | 500 / 500 / 500 | 36 / 500 / 500 | 500 / 500 / 500 | 274, 281, 316 (rerun 289, 294, 287) | 340, 309, 306 (278, 285, 353) |

- **Corrects P1:** the batch form is not safe. It lost 500 of 500 once the writes really landed inside it.
- Lock cost: no difference above run-to-run noise.

### Outer client inside an interactive transaction (`logs/q1-misuse.log`, `q1-extra.log`)

- With a keepalive timer (as in a server), mutex does **not** hang for ever. The tx timeout (1000 ms) fires, `P2028`, and later writes work. `fix` and `libsql` behave the same.
- **P1's "hangs forever" was the script:** with no keepalive, node exits with `Detected unsettled top-level await`, code 13. (Inferred: Prisma's timer does not keep node alive.)
- **The blocked outer write still commits after the P2028** (`outerRowsPersisted: 1`). The caller saw an error, the row is there.
- AsyncLocalStorage check: outer read, outer write, outer batch and outer nested write each failed in 11 to 19 ms with `Error: OUTER_CLIENT_IN_TX: outer Prisma client used inside an interactive transaction; use the tx argument`. Later writes and transactions worked.
- No false positive: 20 `tx.*` reads, a `tx` nested write, and 200 outside writes+reads from other "requests" all succeeded.
- Limit: the check works only for transactions started through the `interactive()` helper. Tested on `mutex` only. A lint rule or one service that wraps `$transaction` would be needed (not tested).
- Lock wait timeout 2000 ms with tx timeout 15000: `LOCK_TIMEOUT: waited 2000 ms`, outer write not persisted. With a tx timeout shorter than the lock timeout, P2028 wins.
- Recovery after tx timeout and after `maxWait` P2028: next write and next transaction OK on base, mutex, fix, libsql.

### Other adapters

- `npm view @prisma/adapter-libsql version` -> 7.10.1. Works with `file:`. Isolated. Slower (table). **Trap:** after one transaction `PRAGMA busy_timeout` went 5000 -> 0 (`logs/q1-busy.log`). With `timeout: 5000` in the adapter config it stayed 5000 (`logs/q1-fix.log`).
- `@prisma/adapter-node-sqlite`: npm 404. Third party `prisma-adapter-node-sqlite` 0.0.1 (github.com/twlite/prisma-adapter-node-sqlite, last change 2025-11-01). Not run.

### Upstream (`logs/upstream.log`, read with `gh api`)

| number | state | title |
|---|---|---|
| [#30623](https://github.com/prisma/orm/issues/30623) | open issue | adapter-better-sqlite3: a query on the base adapter runs inside another caller's open transaction, and that transaction's rollback silently undoes it |
| [#30701](https://github.com/prisma/orm/pull/30701) | merged 2026-11-30 into branch `v7` | fix(adapter-better-sqlite3): make base adapter queries wait for an open transaction |
| [#30881](https://github.com/prisma/orm/issues/30881) | open issue | adapter-better-sqlite3: startTransaction() leaks its mutex when BEGIN throws, every later transaction hangs |
| [#30884](https://github.com/prisma/orm/pull/30884) | closed, not merged | fix: release mutex when BEGIN fails |
| [#29933](https://github.com/prisma/orm/issues/29933) | open issue | a single SQLITE_BUSY at COMMIT permanently breaks all subsequent transactions and silently loses acknowledged writes |
| [#29955](https://github.com/prisma/orm/pull/29955) | open PR | fix(adapter-better-sqlite3): recover from failed transactions |

- #30701 is in the 7.11.0-dev.18 tarball (observed: queries take the lock, and the `catch` releases it). npm `latest` is still 7.10.1. `8.1.0-dev.12` does not have it (observed in the tarball).
- #29933 (BUSY at COMMIT) was **not reproduced or tested** here.

## Q2a. Claim and NULL (`node q2a.ts`, `logs/q2a.log`)

- `@default(now())` through Prisma stores `2026-12-22T06:41:20.337+00:00`. A `$queryRaw` Date parameter writes the same format. Claimed, refused at once, refused after 4.5 s, claimed after 5.2 s.
- The DB-level default (`CURRENT_TIMESTAMP`) stores `2026-12-22 06:41:20`. It is claimed.
- **Hazard:** a lease written by SQL `datetime('now','+1 hour')` was claimed at once. Space sorts before `T`, so any same-day value in that format counts as expired. Write `lockedUntil` only through Prisma parameters.
- NULL is never claimed (tested on a nullable copy table; 0 rows). The real column is NOT NULL and rejects NULL.
- Same results on all four variants for format and claim; the timing, NULL and `datetime()` checks ran on base and fix.

## Q2b. Two processes (`node q2b.ts <variant> <shape>`, `logs/q2b*.log`)

200 pending rows, both relays drain (claim, `queue.add`, mark) while each process sends 250 updates. WAL, busy_timeout 5000, start barrier. 5 runs per cell. Claims counted from each process's own log. Persisted = sum of task counters.

| variant | update shape | claims / unique | failed updates of 500, per run | reported OK but lost | total ms |
|---|---|---|---|---|---|
| base | plain `update` | 200/200 in 5 of 5 | 0 | 0 | 198-206 |
| mutex | plain | 200/200 | 0 | 0 | 200-239 |
| fix | plain | 200/200 | 0 | 0 | 199-229 |
| libsql | plain | 200/200 | 0 | 0 | 239-252 |
| base | tx: read then write | 200/200 | 126, 107, 103, 99, 113 | 0 | 207-420 |
| mutex | tx | 200/200 | 107, 91, 97, 80, 105 | 0 | 214-220 |
| fix | tx | 200/200 | 99, 111, 109, 102, 118 | 0 | 209-220 |
| libsql | tx | 200/200 | 135, 137, 134, 138, 128 | 0 | 322-453 |
| base | tx + `BEGIN IMMEDIATE` | 200/200 | 0 | 0 | 336-405 |
| mutex | tx + `BEGIN IMMEDIATE` | 200/200 | 0 | 0 | 293-389 |
| fix | tx + `BEGIN IMMEDIATE` | 200/200 | 0 | 0 | 282-429 |
| mutex | tx + lock-first write | 200/200 | 0 | 0 | 288-358 |

- Failures were `SQLITE_BUSY_SNAPSHOT` and `SQLITE_BUSY` at the write step of a deferred transaction (libsql: codes 517 and 5). The caller sees **`P1008: Operation has timed out`**, not a busy error. busy_timeout does not help. A search for "SQLITE_BUSY" in app logs would find nothing.
- Each process claimed between 62 and 138 rows, and updates completed while the drain ran (`updDuringDrain`), so the runs did overlap.
- No claim or mark errors in any run.
- Lost writes did not show here even on `base`: no transaction rolled back after an outside write in the plain shape, and the failing tx writes failed on their first write. Q1 is the isolation test.

### `BEGIN IMMEDIATE` when the lock is held > 5 s (`node q2-wedge.ts`, `logs/q2-wedge.log`)

| variant | while locked | later transactions |
|---|---|---|
| mutex on 7.10.1 + BEGIN IMMEDIATE | P1008 after 5203 ms | **all fail `P2028 Unable to start a transaction`** (#30881) |
| fix + BEGIN IMMEDIATE | P1008 | OK |
| mutex on 7.10.1 + lock-first write | P1008 | OK |

- Do not patch `BEGIN` to `BEGIN IMMEDIATE` on 7.10.1. Instead, run `DELETE FROM _prisma_migrations WHERE 0` as the first statement of each transaction, in the wrapper (`lockFirst` in `lib.ts`). Batch and nested writes with lock-first are in the combined run below.
- **The busy wait blocks the event loop:** 0 ticks of a 100 ms timer during 5.2 s. better-sqlite3 is synchronous. Short transactions matter.

## Q2c. Kill -9 between add and mark (`node q2c.ts`, `logs/q2c.log`)

Relay prints `ADDED`, pauses, gets SIGKILL. A new process runs inside the lease, then after it. Variant `mutex`.

| first job at re-add time | inside lease | after 5.2 s | BullMQ jobs for the id | times processed |
|---|---|---|---|---|
| still waiting | nothing claimable | re-add, row `handed_off` | 1 | 1 |
| completed, kept | nothing claimable | re-add, row `handed_off` | 1 (completed) | 1 |
| completed, removed (`removeOnComplete: true`) | nothing claimable | re-add, row `handed_off` | 0 after processing | **2** |

So a second job is created once the first is removed. Keeping completed jobs well past the lease narrows this but does not close it (inferred: an api outage can last longer than any retention). `removeOnComplete` by age or count was not tested. The E5 scenario's "exactly 2 deliveries" must come from the events unique key, which this prototype did not run.

## Follow-up checks (`q3-checks.ts`, `q3-ext.ts`, `ALL=1`)

### Failed COMMIT (`logs/q3-commit-ext.log`)

COMMIT was made to throw `SQLITE_BUSY` once (injected below the wrapper; not a real busy). This is #29933.

| | SQLite still in a transaction | next plain write | next transaction | rows visible to another process |
|---|---|---|---|---|
| no guard | **yes**, no ROLLBACK sent | reports OK | fails `cannot start a transaction within a transaction` | **none** |
| `commitGuard` | no | OK | OK | both |

Without the guard, acknowledged writes are lost and transactions stay broken. `fix` was not tested; its `commit()` also only unlocks (read), so expect the same.

### Where the outer-client check must live

The adapter-level check (used in the Q1 section) is **wrong for `findUnique`**, which Prisma batches per tick (`logs/q3-checks.log`):

- outside call first: the inner outer-client call was **not caught**, and the tx ran into its timeout.
- inside call first: the innocent outside request was **also rejected**.

A client extension (`base.$extends({ query: { $allOperations } })`, with transactions started on the unextended `base`) was right in both orders, and caught outer `create`, `$queryRaw`, batch and nested write. `tx.*` calls, nested and raw included, passed (`logs/q3-ext-final.log`, run with lock + lock-first + commitGuard). It covers only transactions started through the helper.

### Combined configuration (`ALL=1`, `logs/q4-all*.log`)

`ALL=1` = lock + adapter-level check + lock-first (+ commitGuard in `q4-all-guard.log`).

- Q1 three scenarios: 500 reported OK, 500 surviving in all, including batch and nested write with lock-first. 2000 inserts 174-194 ms sequential, 174-233 ms concurrent.
- outer read/write rejected, no false positive with 200 outside calls, recovery after tx timeout and `maxWait`, recovery after a held lock: all OK.
- Q2b `tx` shape, 5 runs: 200/200 claims, 0 failed updates, 0 lost, 303-753 ms (run before commitGuard was added).
- Not run as one unit: the **extension** check with Q1 load and Q2b.

### SQLite copies

The dev.18 adapter also resolves to better-sqlite3 12.11.1. P1's `.pnpm` folder holds 12.11.1 and 13.2.0 too. Do not add a second better-sqlite3 major to the app and open the same file with it in the API process: two SQLite copies in one process do not see each other's locks. The first run of the wedge test showed this (the held lock was ignored).

`lockFirst` uses the `_prisma_migrations` table. A database made with `prisma db push` has none; use another table there.

## Commands

```sh
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd app && corepack pnpm install
DATABASE_URL=file:$PWD/data/base.db npx prisma migrate dev --name init && npx prisma generate
# then set WAL once on data/base.db
docker run -d --name <unique> -p 127.0.0.1::6379 redis:7-alpine   # write its port to ../redis.port
node q1.ts <base|mutex|libsql|fix>; node q1-misuse.ts <variant> <case>; node q1-extra.ts; node q1-busy.ts
node q3-checks.ts <commit-fail|find-inner|find-tick>; GUARD=1 node q3-checks.ts commit-fail; node q3-ext.ts; ALL=1 <any of the above>
node q2a.ts; node q2b.ts <variant> <plain|tx|txImmediate|txLockFirst>; node q2-wedge.ts; node q2c.ts
```

## Not tested

Better Auth on top of the wrapper (it must use the same guarded client), NestJS wiring, a real (not injected) BUSY at COMMIT, the checks on `fix` or `libsql`, lock-first on libsql, savepoints / nested `$transaction`, the events side, load beyond 2 processes.

The test containers were removed.
