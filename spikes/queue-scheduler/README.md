# queue-scheduler spike

Contract (same for every candidate)
- Payload about 100 bytes JSON `{id, t, p}`; `t` is wall-clock ms taken right before the enqueue call.
- "4 workers" = 4 separate processes, concurrency 1 each. Producer uses the normal single-enqueue API, at most 100 in flight (no bulk API).
- Bench handler does no work and keeps latency in memory (no SQLite on the hot path). jobs/s = 10,000 / (last completion - first enqueue).
- Kill test: 2 worker processes, SQLite file (WAL, busy_timeout) with `attempts`, `completions`, `done(job_id PRIMARY KEY)`. Job `k-marker` writes its attempt row then sleeps 5 s; the harness polls that row and runs `kill -9` on the pid.
- Round-robin order, start candidate rotated each run, one uncounted warm-up, FLUSHALL and NATS stream delete before each run, 1-min load average stored per run.

Setup
```
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
docker run -d --name q-redis -p 127.0.0.1:56800:6379 redis:7 redis-server --save '' --appendonly no
docker run -d --name q-nats  -p 127.0.0.1:56801:4222 -p 127.0.0.1:56802:8222 nats:latest -js -m 8222
(cd ts && npm i)                     # versions pinned in ts/package.json
(cd go && go build -o bin/qs .)      # versions pinned in go/go.mod
ln -sfn ../ts/node_modules bench/node_modules
```
Run (from `bench/`): `node run.mjs bench` (throughput, about 20 min), `node run.mjs kill` (about 25 min), `node run.mjs misc` (retry, delay, dedup, about 2 min), `node run.mjs sched` (5 min). Raw output goes to `data/` (gitignored). `ONLY=bullmq,asynq node run.mjs kill` limits the kill test.

Line counts: marker comments `[retry:start]`..`[retry:end]`, `[delay:*]`, `[dedup:*]`, `[dlq:*]`, `[reclaim:*]`, `[lock:*]`, `[elector:*]` in the source files.
