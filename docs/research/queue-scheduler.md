# Queue and scheduler (areas 5 and 6)

Run 2026-12-20. Raw numbers: `results/queue-scheduler-2026-12-20.json`. Sources with exact quotes: `docs/research/sources/queue-scheduler.md`. Spike code: `spikes/queue-scheduler/` (README has the rerun commands).

## 1. Question and candidates

Quake Watch needs a message-driven worker (match a quake to watch areas, send webhooks) and a scheduled worker (poll USGS every minute). The queue must not need Postgres. Redis 7.4.12 and NATS 2.15.4 (JetStream) ran in Docker (`q-redis`, `q-nats`, ports 56800 and 56801, removed at the end).

| Language | Candidate | Version |
|---|---|---|
| TS | BullMQ (Redis) | 6.9.0 (ioredis 6.2.0) |
| TS | Redis Streams consumer group, plain ioredis | ioredis 6.2.0 |
| TS | NATS JetStream | @nats-io/jetstream 3.5.0 |
| Go | asynq (Redis) | v0.26.0 |
| Go | Watermill + Redis Streams | watermill v1.5.3, redisstream v1.4.5 |
| Go | NATS JetStream | nats.go v1.56.0 |

Schedulers: croner 11.2.0, BullMQ job schedulers 6.9.0, @nestjs/schedule 12.0.4 (docs only), robfig/cron v3.0.1, gocron v2.23.2 (+ gocron-redis-lock v2.2.1, redsync v4.13.0), asynq scheduler v0.26.0, plus one extra: the NATS server-side message scheduler (ADR-51).

Not built, as instructed: pg-boss and River. Node 24.20.0, Go 1.27.5, Mac M3 16 GB, Docker 8 CPUs / 7.65 GiB.

### What "needs Postgres" rules out
- pg-boss: "pg-boss is a job queue built in Node.js on top of PostgreSQL." Ruled out.
- River: the brief said Postgres-only. River's current docs say the opposite: "River supports PostgreSQL and SQLite." and "River mainly targets Postgres, but is equipped with experimental support for SQLite." So River is NOT ruled out by the database rule. I did not build it (instruction). It is the only candidate that could enqueue inside the same SQLite transaction as the business write. Marked experimental by its authors. Worth a follow-up spike if the owner wants a Go queue with no Redis.
- Consequence for every candidate I built: none can join a SQLite transaction. The dual-write window in `security.md` section 3.3 applies to all of them. Fix is an outbox table plus a relay that enqueues, which is about the same code as the hand-written retry here and is not measured in this area.

## 2. Method

- Same contract for all (README in the spike): payload about 100 bytes, `t` = wall clock right before the enqueue call; 4 worker processes with concurrency 1; producer uses the normal single-enqueue API with at most 100 in flight (no bulk API, because asynq and Watermill have none); handler does nothing and keeps latency in memory (no SQLite on the hot path).
- Throughput: 10,000 jobs, 1 uncounted warm-up, 5 counted runs, round-robin with rotated start, FLUSHALL and NATS stream delete before each run. Load average (1 min) recorded per run, shown below.
- Kill: 2 worker processes, SQLite WAL file with `attempts`, `completions`, `done(job_id PRIMARY KEY)`. `k-marker` sleeps 5 s after writing its attempt row; the harness sends `kill -9` to that pid. 10 other jobs are enqueued with it. 3 reps per candidate, run one candidate at a time, defaults of each library.
- Retry/delay/dedup: one run per candidate; line counts are the marked regions in the spike source (they include some test scaffolding, so read them as upper bounds; the library call itself is 1 to 3 lines for built-ins).
- Scheduler: all 24 scheduler processes ran in one 305 s window (2 instances each), separate key prefixes. This is a correctness test, not a speed test, so sharing the window is fine. Both instances run a job every 10 s writing a row to SQLite. Runs less than 3 s apart count as one logical tick. Expected: 30 ticks.

Caveat on load: the owner's browser was running. 1-min load before the throughput runs was 10.9 to 16.3 on 8 cores. Idle load during the scheduler test was 3.4 to 4.1. The benchmark itself adds load (4 workers, a producer, Docker), so the higher figure is not all background.

## 3. Results

### 3.1 Throughput and latency (10,000 jobs, 4 workers, 5 runs)

| Candidate | jobs/s median (min-max) | latency p50 ms median (min-max) | p95 ms | p99 ms median (min-max) | workers RSS MB (sum of 4) |
|---|---|---|---|---|---|
| NATS JetStream (Go) | 2570 (1389-2759) | 1809 (1589-3462) | 3373 | 3500 (3133-6492) | 79 |
| NATS JetStream (TS) | 2188 (2051-2365) | 1919 (1587-2275) | 3400 | 3474 (3168-4024) | 286 |
| Watermill + Redis Streams (Go) | 1749 (710-1876) | 2856 (2566-7513) | 4433 | 4569 (4116-9627) | 94 |
| BullMQ (TS) | 1574 (805-1696) | 3062 (2759-6543) | 4806 | 4943 (4819-9309) | 388 |
| Redis Streams plain (TS) | 1410 (754-1456) | 3321 (3012-6584) | 6407 | 6695 (6365-12123) | 328 |
| asynq (Go) | 652 (552-1234) | 7959 (3889-10854) | 12946 | 13260 (7207-14807) | 100 |

Per-run jobs/s (runs 1 to 5):
- NATS Go 2585, 1389, 2759, 1453, 2570
- NATS TS 2051, 2188, 2354, 2105, 2365
- Watermill 1749, 710, 1876, 776, 1864
- BullMQ 1574, 805, 1591, 816, 1696
- Streams 1199, 1456, 1410, 754, 1443
- asynq 1198, 652, 1234, 552, 639

Reading it:
- Latency here is mostly queue wait. The producer enqueues 10,000 jobs in a median 0.5 to 1.7 s per candidate (max 6 s for asynq in a slow run), workers drain at 0.6 to 2.6k jobs/s, so late jobs wait most of the drain time. It is not per-job overhead.
- Spread is large. Runs 2 and 4 were about half speed for BullMQ, Watermill and NATS Go in the same windows, and the order was rotated, so the cause looks like time-based (background load bursts), not position. NATS TS was the only candidate stable across all 5 (2051-2365). I could not prove the cause.
- All 5 runs of every candidate consumed exactly 10,000 (no loss, no extra deliveries).
- What limits it: 4 sequential consumers (concurrency 1 each) over a network round trip per job, on a shared 8-core Mac. The producer was not obviously the limit (it finished enqueueing well before the drain ended in most runs; it was slower in the slow runs, so producer and workers compete for the same CPUs there). I did not profile further. asynq is slowest in this setup; I did not find why (it does a Lua dequeue per task and a 1 s idle poll; unverified).
- Order of magnitude is the same for 5 of 6 (about 1.4k to 2.6k jobs/s). Quake Watch needs far less: the USGS feed gives tens of events per minute.

### 3.2 Kill a worker mid-job (R2), defaults, 3 reps each

Count: 11 jobs enqueued; `lost` = enqueued minus distinct rows in `done`. Marker attempts = 2 means the job ran again.

| Candidate | lost | marker attempts / completions | seconds from kill to second attempt (3 reps) | What sets the time (source) |
|---|---|---|---|---|
| BullMQ | 0 | 2 / 1 | 59.4, 59.6, 89.6 | lockDuration 30 s, stalledInterval 30 s, maxStalledCount 1 (worker.js line 40) |
| Redis Streams, no reclaim loop | 1 (the marker) | 1 / 0 | never (waited 100 s) | no timeout exists; the message stays pending |
| Redis Streams, with hand-written XAUTOCLAIM loop | 0 | 2 / 1 | 32.0, 32.0, 31.8 | my choice: min-idle 30 s, loop every 5 s (5 lines) |
| NATS JetStream (TS) | 0 | 2 / 1 | 30, 30, 30 | AckWait server default 30 s |
| NATS JetStream (Go) | 0 | 2 / 1 | 30, 30, 30 | same |
| asynq | 0 | 2 / 1 | 159.8, 159.1, 95.5 | lease 30 s, recoverer runs every 1 min, then the retry goes through the retry set with the default backoff and a 5 s forwarder |
| Watermill + Redis Streams | 0 | 2 / 1 | 64.4, 64.2, 64.4 | MaxIdleTime 60 s, ClaimInterval 5 s |

- No job was lost by any library that has a lease or reclaim. No job completed twice, because the killed attempt never finished its side effect. A kill after the side effect and before the ack would give a duplicate in all of them (at-least-once); not measured. Handlers must be idempotent (R2 says so). The `done` primary key was the idempotency check.
- Retry waits at defaults range from 30 s (NATS) to about 160 s (asynq). All can be tuned (lock duration, AckWait, MaxIdleTime, lease is a constant in asynq, `LeaseDuration`, not a config field I found). I tested defaults only.
- An earlier harness run showed false failures (jobs "lost", marker never started) because worker processes from a failed attempt were still alive and consuming. Fixed by killing every started process after each candidate; the numbers above are from the clean rerun. The failed attempts were my harness bug, not library behavior.

### 3.3 Retry with backoff, dead letter after N failures

Setup: a job that always fails, 4 attempts, backoff 1 s, 2 s, 4 s. Times are ms from enqueue.

| Candidate | Retry/backoff | Dead letter | Observed attempt times (ms) | Marked lines |
|---|---|---|---|---|
| BullMQ | built in (`attempts`, `backoff: {type:'exponential'}`) | the failed set is the dead set; a separate DLQ queue would be hand-written (not built) | 34, 1068, 3081, 7134; job in failed set | 5 |
| Redis Streams | hand-written (re-add with attempt counter and a ZSET delay) | hand-written (XADD to a dlq stream) | 3, 2161, 5331, 10587; dlq length 1 | 5 for retry + DLQ, plus the 11-line delayed-pump shared with delay |
| NATS TS | built in redelivery (`max_deliver`, `backoff` list) | not built in: the server publishes a MAX_DELIVERIES advisory; republish by hand | 6, 1007, 3009, 7020; advisory count 1 | 1 + 3 for DLQ |
| asynq | built in (`MaxRetry`, `RetryDelayFunc`) | built in: archive set | 549, 5537, 10785, 16110; archived 1 | 12 (includes server setup) |
| Watermill | middleware `Retry` + `PoisonQueue` (both shipped) | built in as a middleware to a dlq topic | 19, 1020, 3022, 7022; dlq message 1 | 8 |
| NATS Go | built in redelivery | same as NATS TS | 11, 1014, 3016, 7016; advisory count 1 | 3 + 4 for DLQ |

- asynq retries are late: 1 s, 2 s, 4 s were requested but the gaps were 5.0, 5.2, 5.3 s. The forwarder checks the retry set every 5 s (`defaultDelayedTaskCheckInterval = 5 * time.Second`, configurable with `DelayedTaskCheckInterval`).
- Watermill's Retry middleware sleeps inside the handler call (in process), so the message stays in flight while it waits. A worker crash during the wait falls back to the 60 s reclaim.
- NATS: BackOff applies only to not-acked messages, "not messages that were nack'ed" (nats.go comment). My test used no-ack.

### 3.4 Delayed job (30 s) and dedup by id

| Candidate | Delay | Observed | Dedup by id | Observed |
|---|---|---|---|---|
| BullMQ | built in (`delay`) | ran at 30.07 s | built in (`jobId`; also `deduplication` option with Simple, Throttle, Debounce modes) | second add ignored, 1 run. Note: removed jobs free the id, with `removeOnComplete` too |
| Redis Streams | hand-written (ZSET + poller, 11 lines) | ran at 31.3 s | hand-written (`SET NX EX`, 1 line) | second not enqueued |
| NATS TS | built in on server 2.12+ (header `Nats-Schedule: @at <time>`, stream flag `allow_msg_schedules`), 3 lines | ran at 30.0 s | built in (`Nats-Msg-Id`, the duplicate flag in the publish ack) | second publish got `duplicate: true` |
| asynq | built in (`ProcessIn`) | ran at 31.3 s (5 s forwarder granularity) | built in: `TaskID` (ErrTaskIDConflict) and `Unique(ttl)` (ErrDuplicateTask, "best-effort") | both errors returned as documented |
| Watermill + Redis Streams | NOT supported: `delay.Message` only sets metadata | delivered at 318 ms, i.e. not delayed | partly: `Deduplicator` middleware exists, default store is an in-process map (not shared by 4 workers); a shared store means writing an `ExpiringKeyRepository` | 1 handler run in one process; cross-process not tested |
| NATS Go | built in (same as TS) | ran at 29.4 s (RFC3339 time has whole seconds) | built in | `duplicate: true` on second |

Watermill's docs list only PostgreSQL and MySQL as Pub/Subs that support delay. So on Redis Streams a delay needs the same hand-written pump as plain Redis Streams.

### 3.5 Scheduler: 2 instances, job every 10 s, 305 s, expected 30 ticks

Runs per logical tick (target 1). Drift: for cron-expression candidates, ms after the 10 s wall-clock boundary (first run of the tick); for `@every` candidates (no boundary), the absolute error of the gap between ticks.

| Candidate | Runs (expect 30) | Runs per tick | Drift ms p50 / max | Needs lock or leader? | Lines to fix |
|---|---|---|---|---|---|
| croner, no lock | 60 | 2 | 3 / 18 | yes | - |
| croner + Redis `SET NX PX 9000` | 30 | 1 | 10 / 62 | (that is the lock) | 1 |
| @nestjs/schedule | not run | docs only | - | in-process cron (depends on `cron` 4.4.0), so same as croner: yes (inferred) | 1 (same lock) |
| BullMQ job scheduler, same id on both | 30 | 1 | 21 / 48 | no, it is in Redis | 1 (`upsertJobScheduler`) |
| robfig/cron, no lock (inactive repo, v3.0.1 from 2020) | 60 | 2 | 6 / 23 | yes | - |
| robfig/cron + Redis `SET NX PX` | 30 | 1 | 11 / 62 | (that is the lock) | 3 |
| gocron, no lock | 60 | 2 | 2 / 12 | yes | - |
| gocron + redis locker, default options | 60 | 2 | 9 / 25 | locker is configured, but it does not stop duplicates | 3 (config) |
| gocron + redis locker, `WithTries(1)` | 30 | 1 | 8 / 29 | locker | 1 extra option |
| gocron + hand-written Redis elector | 30 (all on instance B) | 1 | 19 / 49 | elector, hand-written (no Redis elector in the go-co-op list I found) | 11 |
| asynq scheduler, plain | 60 | 2 | 288 / 791 | yes | - |
| asynq scheduler + `Unique(9s)` | 30 | 1 | 321 / 664 | uniqueness lock | 1 |
| NATS server-side schedule (extra) | 30 | 1 | 2 / 19 | no (server holds the single schedule; both instances published the same definition) | 3 |

- The gocron default locker failed because redsync defaults to `tries: 32` and `expiry: 8 s`: the instance that loses the first attempt keeps retrying and takes the lock after the winner releases it ("The lock is held for the duration of the job's run", gocron `distributed.go`). My job takes about 1 ms. `WithTries(1)` gave exactly 1 per tick. With real clock skew between hosts the late instance can still run after the lock is released (gocron notes this limit); not tested because both instances were on one clock.
- The elector variant ran everything on one instance (B). Failover (killing B) was not tested.
- asynq scheduler drift (about 300 ms) includes enqueue plus worker pick-up, not only the cron firing.
- A lock keyed with `SET NX PX 9000` needs the two instances to fire within 9 s of each other; per-tick keys remove that assumption. I used the fixed key.

## 4. Repo health (from `docs/research/repo-health.md`, not remeasured)

| Repo | First response (h, median / mean) | Issue resolution | Last release | Absence factor | Scorecard |
|---|---|---|---|---|---|
| taskforcesh/bullmq | 61.7 / 510.4 | 5.6 / 130 days | 2026-12-18 | 2 | 7.4 |
| hibiken/asynq | 1753.1 / 4888.1 | 554.1 / 1288.5 days | 2026-02-03 (1 release in window) | 2 | 4.2 |
| ThreeDotsLabs/watermill | 913.8 / 2504.6 | 250.3 / 1036.6 days | 2026-08-25 | 2 | 5.2 |
| nats-io/nats-server | 7.1 / 181.3 | 7.9 / 612.2 days | 2026-12-15 | 2 | 7.6 |
| redis/ioredis | 4.9 / 27.5 | 979.4 / 1670.5 days | 2026-12-14 | 4 | not scanned |
| Hexagon/croner | 13 / 1193.7 | 10 / 133.1 days | 2026-12-17 | 2 | not scanned |
| nestjs/schedule | 375.4 / 1700.3 | 0.2 / 68 days | 2026-11-13 | 1 | 3.5 |
| go-co-op/gocron | 5.3 / 2394.4 | 2.9 / 56.8 days | 2026-11-18 | 4 | 6.6 |
| robfig/cron | 749.6 / 749.6 | - | none (latest tag 2020-01-04) | none | 2.5 |

asynq and Watermill reply slowly (first response median 73 and 38 days). robfig/cron has no commits in the window. riverqueue/river (row exists) first response 6.9 h, release 2026-12-18.

## 5. Data favors

- Speed: data favors NATS JetStream because it had the highest median jobs/s in both languages (2570 Go, 2188 TS vs 652 to 1749 for the rest) and the TS client was the only candidate with a tight spread (2051-2365). The gap to BullMQ and Watermill is within the load noise of runs 2 and 4. asynq was slowest (652).
- Kill a worker (R2): no difference in outcome among BullMQ, NATS, asynq, Watermill (all retried, 0 lost). Plain Redis Streams loses the job unless you write the claim loop (5 lines, then 32 s). NATS retried fastest and with no tuning (30 s).
- Retry and dead letter: data favors asynq and Watermill (DLQ in the box) and BullMQ (failed set) for least code; NATS needs about 3 hand-written lines for a DLQ; plain Streams needs about 5 plus the delay pump.
- Delay and dedup: data favors BullMQ, asynq and NATS (all built in). Watermill on Redis Streams has no delay; plain Streams needs 11 hand-written lines for delay.
- Scheduler (exactly one run per tick): data favors BullMQ job schedulers and the NATS server-side schedule because they gave 30 of 30 with no lock code written by us. The in-process crons (croner, robfig, gocron) gave 60 runs without a lock, so each needs a lock of 1 to 3 lines (or 11 for an elector). gocron's own Redis locker with defaults also gave 60; it needed `WithTries(1)`.
- Cross-cutting: "no difference found" on whether any candidate is clearly better for Quake Watch's load; all handle it by 1000x. The choice is about code, ops and the dual-write window.

## 6. Open questions and limits

- Load: the owner's browser ran during every test; 1-min load 11 to 16 during throughput. Throughput spread (min to max about 2x) reflects that. Rerun on a quiet machine to tighten.
- River supports SQLite (experimental) contrary to the brief. Not built. It is the only candidate that can enqueue in the SQLite transaction. Needs its own spike if wanted.
- Not measured: kill after a side effect and before ack (duplicate delivery), tuned kill timings, Redis restart (R4), NATS in a cluster, queue persistence settings (Redis ran with `--save ''`, no AOF, so a Redis restart loses jobs; NATS stream used default file storage), concurrency above 1 per worker, bulk enqueue, DLQ as a separate BullMQ queue, elector failover, gocron locker with a long job, a lock with per-tick keys.
- NATS message scheduling (ADR-51) needs server 2.12+ and is newer than the rest; the ADR still lists one revision with server version "TBD". The nats.go and JS clients let me send the headers with no special API, which worked on 2.15.4.
- Watermill dedup across 4 workers was not tested (the default store is per process, from the source).
- @nestjs/schedule was not run; the docs page text could not be extracted, so the "same as croner" claim is inferred from its `cron` dependency.
- Memory: RSS is the sum of 4 workers at the end of a run, from `ps` (Node about 70 to 100 MB each, Go about 20 to 25 MB).

## Reviewer notes (main session, 2026-12-20)

- Brief error corrected: River is not Postgres-only. Its README (main, read with `gh api`): "River is a fast, transactional job queue backed by Postgres or SQLite." The repo has a `riverdriver/riversqlite` driver. Not built here. Trade-off to weigh: River on SQLite can enqueue in the same transaction as the business write (no dual-write window), but it is Go-only and ties the queue to the database, so a move to MongoDB would also mean replacing the queue.
