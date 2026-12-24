# Sources: queue-scheduler

All fetched 2026-12-20 with `curl` from raw files (no summarising tool), so quotes are exact. Source-code quotes are from the module versions pinned in `spikes/queue-scheduler/go/go.mod` and `ts/package.json`.

## pg-boss README
- URL: https://raw.githubusercontent.com/timgit/pg-boss/master/README.md
- Quote (intro): "pg-boss is a job queue built in Node.js on top of PostgreSQL."
- Quote: "pg-boss relies on SKIP LOCKED, a Postgres feature built for message queues"
- Used for: pg-boss needs Postgres, so it was not built.

## River docs, Getting started and Using with SQLite
- URL: https://riverqueue.com/docs and https://riverqueue.com/docs/sqlite
- Quote (Getting started, Prerequisites): "River supports PostgreSQL and SQLite."
- Quote (same page): "This guide uses PostgreSQL, River's primary database target."
- Quote (SQLite page, meta description): "River mainly targets Postgres, but is equipped with experimental support for SQLite."
- River latest release by GitHub API: v0.51.3, 2026-12-18.
- Used for: the task brief said River is Postgres-only. The docs say it also supports SQLite (experimental). Not built, as instructed. Flagged in the report.

## BullMQ docs: Stalled jobs
- URL: https://raw.githubusercontent.com/taskforcesh/bullmq/master/docs/gitbook/guide/workers/stalled-jobs.md
- Quote: "A stalled job is moved back to the waiting status and will be processed again by another worker, or if it has reached its maximum number of stalls, it will be moved to the _failed_ set."
- Source code (bullmq 6.9.0, `dist/esm/classes/worker.js` line 40): `lockDuration: 30000, ... maxStalledCount: 1, stalledInterval: 30000`.
- Used for: kill test explanation (retry after 30 s lock + 30 s stalled check).

## BullMQ docs: Retrying failing jobs
- URL: https://raw.githubusercontent.com/taskforcesh/bullmq/master/docs/gitbook/guide/retrying-failing-jobs.md
- Quote: "To retry a job automatically when it fails, add it with the `attempts` option set to the maximum number of attempts, and optionally a `backoff` strategy (fixed, exponential or custom)"
- Quote: "When a processor throws an exception, the worker will catch it and move the job to the failed set."
- Used for: retry and dead-letter row (failed set is the built-in dead set).

## BullMQ docs: Job Ids and Deduplication
- URL: https://raw.githubusercontent.com/taskforcesh/bullmq/master/docs/gitbook/guide/jobs/job-ids.md
- Quote: "if you add a job with an existing id then that job will just be ignored and not added to the queue at all."
- Quote: "Jobs that are removed from the queue (either manually, or when using settings such as `removeOnComplete`/`removeOnFailed`) will **not** be considered as duplicates"
- URL: https://raw.githubusercontent.com/taskforcesh/bullmq/master/docs/gitbook/guide/jobs/deduplication.md
- Quote: "The Simple Mode extends the deduplication duration until the job's completion or failure."
- Quote: "In the Throttle Mode, deduplication works by assigning a delay (Time to Live, TTL) to a job upon its creation."
- Used for: dedup row.

## BullMQ docs: Job Schedulers
- URL: https://raw.githubusercontent.com/taskforcesh/bullmq/master/docs/gitbook/guide/job-schedulers/README.md
- Quote (code comment): "Creates a new Job Scheduler that generates a job every 1000 milliseconds (1 second)"
- Used for: scheduler candidate (`upsertJobScheduler`).

## asynq source (v0.26.0)
- Files: `internal/rdb/rdb.go`, `server.go`, `client.go` in module github.com/hibiken/asynq@v0.26.0.
- Quote (rdb.go): "LeaseDuration is the duration used to initially create a lease and to extend it thereafter." with `const LeaseDuration = 30 * time.Second`
- Quote (server.go): `interval: 1 * time.Minute,` in the `newRecoverer` call; `defaultDelayedTaskCheckInterval = 5 * time.Second`
- Quote (client.go): `defaultMaxRetry = 25`; "ErrTaskIDConflict indicates that the given task could not be enqueued since its task ID already exists."
- Used for: kill test timing (lease 30 s, recoverer every 1 min) and retry timing (5 s forwarder).

## asynq wiki: Task Retry, Unique Tasks, Periodic Tasks
- URLs: https://raw.githubusercontent.com/wiki/hibiken/asynq/Task-Retry.md, .../Unique-Tasks.md, .../Periodic-Tasks.md
- Quote (Task Retry): "By default, `asynq` will retry a task up to 25 times. Every time a task is retried it uses an exponential backoff strategy to calculate the retry delay."
- Quote (Task Retry): "the task will be moved to the **archive** for debugging and inspection purposes"
- Quote (Unique Tasks): "it's possible to enqueue a duplicate task if the lock has expired before the task gets processed."
- Quote (Periodic Tasks): "You have to ensure only a single scheduler is running for a schedule at a time, otherwise you'd end up with duplicate tasks."
- Used for: retry/DLQ, dedup, and scheduler rows.

## Watermill redisstream source (v1.4.5) and docs
- File: `pkg/redisstream/subscriber.go`. Quote: `DefaultClaimInterval = time.Second * 5`, `DefaultMaxIdleTime = time.Second * 60`.
- URL: https://raw.githubusercontent.com/ThreeDotsLabs/watermill/master/docs/content/advanced/delayed-messages.md
- Quote: "**The delay metadata does nothing by itself. You need to use a Pub/Sub implementation that supports it to make it work.**"
- Quote (Supported Pub/Subs): "* [PostgreSQL](/pubsubs/sql/)" and "* [MySQL](/pubsubs/sql/)" (only these two are listed).
- Source `message/router/middleware/deduplicator.go` (v1.5.3): default repository `NewMapExpiringKeyRepository(time.Minute)`, an in-process map.
- Used for: kill test timing, delay and dedup rows.

## NATS JetStream
- nats.go v1.56.0 `jetstream/consumer_config.go`. Quote: "AckWait defines how long the server will wait for an acknowledgement before resending a message. If not set, server default is 30 seconds."
- Quote: "BackOff only applies to messages not acknowledged in specified time, not messages that were nack'ed."
- Quote: "MaxDeliver ... If not set, server default is -1 (unlimited)."
- ADR-51 JetStream Message Scheduler: https://raw.githubusercontent.com/nats-io/nats-architecture-and-design/main/adr/ADR-51.md. Quote: "In this use case the Stream will essentially hold onto a message and publish it again at a later time." and "In all cases the last message on a subject holds the current schedule." Tags: "jetstream, 2.12, 2.14".
- Used for: kill timing, retry, delay, and the `nats-schedule` scheduler candidate (extra, not on the owner's list).

## gocron v2
- README (https://raw.githubusercontent.com/go-co-op/gocron/v2/README.md), "Distributed instances of gocron". Quote: "A locker can be used to lock each run of a job to a single instance of gocron."
- `distributed.go`, Locker doc. Quote: "The lock is held for the duration of the job's run, and it is expected that the locker implementation handles time splay between schedulers." and "the implementation is still vulnerable to clockskew between scheduler instances."
- gocron-redis-lock v2.2.1 uses redsync v4.13.0. redsync `redsync.go` defaults: `expiry: 8 * time.Second`, `tries: 32`.
- Used for: scheduler rows. The 32 default tries explains the 2 runs per tick of `gocron-locker-default`.

## robfig/cron
- URL: https://raw.githubusercontent.com/robfig/cron/master/doc.go. Quote: "parser you saw earlier, except that its seconds field is REQUIRED: cron.New(cron.WithSeconds())"
- go proxy: v3.0.1 published 2020-01-04, the latest version.

## croner README
- URL: https://raw.githubusercontent.com/Hexagon/croner/master/README.md
- Quote: "Built-in overrun protection" and "protect ... Enabled over-run protection. Will block new triggers as long as an old trigger is in progress."
- Used for: croner protects against overlap inside one process only; it has no cross-instance lock.

## @nestjs/schedule
- `package.json` on GitHub master: version 12.0.4, dependency `"cron": "4.4.0"`. Docs page https://docs.nestjs.com/techniques/task-scheduling could not be converted to text by my command, so no docs quote. Statement "in-process cron, needs the same lock as croner" is inferred from the dependency, unverified against the docs text.
