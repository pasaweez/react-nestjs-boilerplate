# WebSocket (Socket.IO): TS vs Go

Written 2026-12-20. Evidence only; no final pick (owner picks). Sources with exact quotes: `docs/research/sources/websocket.md`. Spike code, README with every rerun command: `spikes/websocket/`. Summary numbers: `results/websocket-2026-12-20.json` (per-run raw files in `spikes/websocket/results-raw/`).

## 1. Question and candidates

Does Quake Watch get live pushes in browsers with Socket.IO, sharing JWT auth with HTTP, across 2 API instances through Redis? TS or Go?

| Candidate | Versions | Adapter |
|---|---|---|
| TS `ts-classic` | socket.io 4.8.4, `@socket.io/redis-adapter` 8.3.0 `createAdapter` | Redis Pub/Sub |
| TS `ts-sharded` | same package, `createShardedAdapter` (needs Redis 7.0) | Redis sharded Pub/Sub |
| TS `ts-streams` | `@socket.io/redis-streams-adapter` 0.3.1 | Redis Streams |
| Go `go-classic`, `go-sharded`, `go-streams` | `github.com/zishang520/socket.io/servers/socket/v3` v3.0.6 + `adapters/redis/v3` v3.0.6, go-redis v9.24.1 | same three kinds |
| Go, archived | `github.com/googollee/go-socket.io` v1.7.0 | none (one connect attempt) |

Common: Node v24.20.0, Go 1.27.5, ioredis 6.2.0, jose 6.3.1, golang-jwt/v5 v5.4.0, client `socket.io-client` 4.8.4, Redis 7.4.12 (`redis:7-alpine`, container `ws-redis`, port 56700). The Go plain-WebSocket fallback (coder/websocket) was not built: a Go Socket.IO server passed every check.

I added the sharded adapter as a third TS candidate because the docs recommend it for new work (section 3.1).

## 2. Method

- Both servers expose the same contract: Socket.IO handshake auth (`auth.token`), `subscribe {areaId}` joins room `area:<id>` (with ack), broadcast event `quake.new`, plus plain HTTP `/health`, `/emit` (emit from this instance) and `/bench/start` (in-process 1 msg/s/room emitter with a server timestamp in the payload).
- JWT: the validator from `docs/research/security.md` (RS256 allow-list, `iss`, `aud`, `typ: at+jwt`, required `exp` and `sub`, no leeway), written in jose (TS) and golang-jwt (Go). The handshake middleware calls that one function; an HTTP middleware would call the same one.
- Checks 1 to 4: `bench/correctness.mjs <ts|go> <adapter>`; connection state recovery: `bench/recovery.mjs`; archived Go library: `bench/legacy.mjs`. Two instances on random free ports, no load balancer, clients connect directly. Every server is spawned by the harness and `/health` must answer with the spawned process id (guards against stale servers).
- Load: `bench/load.mjs`. 1,000 `socket.io-client` clients in one Node process, websocket transport only, 50 clients connected per 100 ms. Instance = `floor(i/50) % 2`, room = `i % 50`, so each room has 10 clients on A and 10 on B. Rooms 0 to 24 are emitted by A and rooms 25 to 49 by B (every message crosses Redis for half its audience). 5 s warm-up (ignored), then 60 messages per room (about 230 bytes JSON). Latency = client receive time minus the server timestamp (`performance.timeOrigin + performance.now()` in Node, `time.Now().UnixMicro()` in Go; same host, same clock). Lost = 60 minus unique messages seen, per client. Server RSS sampled every second with `ps`; CPU = delta of `ps` cumulative CPU time over the 60 s window. `ps` and `docker stats` calls are asynchronous: my first version used sync calls, blocked the generator loop and gave a false p95 of 686 ms; fixed before any reported run.
- Order: 6 candidates x 3 runs, order rotated by 2 each run (every candidate sits in a different position each run). Fresh servers and `FLUSHALL` per run. Load average (1 min) is in every result file, before and after.
- Rerun: `cd spikes/websocket/bench && node runall.mjs 3 && python3 -I results.py` (see the spike README for setup).

Machine: Apple M3 8 cores, 16 GB, Docker 8 CPUs and 8.2 GB. The owner's browser and other processes were running: 1-minute load average was 4.9 to 12 before and after the 60 s runs (one reading of 17.5) and 13 to 20 during the headroom probe. Not a quiet machine.

## 3. Results

### 3.1 Which Redis adapter (docs and repo state)

- Docs, Redis adapter page, Usage: "For new developments, we recommend using the sharded adapter, which takes advantage of the sharded Pub/Sub feature introduced in Redis 7.0." The sharded adapter is in the same package (`createShardedAdapter`).
- Is `@socket.io/redis-adapter` finished or replaced? Neither. The docs adapters page lists "the Redis adapter" and "the Redis Streams adapter" as maintained by the Socket.IO team. GitHub API 2026-12-20: not archived, pushed 2026-06-22; commits since the 8.3.0 release (2024-03-13): `test: test with redis@5` and `test: add test with ioredis and Redis cluster (#570)` (2026-01-20), `docs: add security notice` (2026-06-22). So the 3 commits in 12 months in repo-health are tests and docs on a stable package.
- Streams adapter docs: "this adapter will properly handle any temporary disconnection to the Redis server and resume the stream without losing any packets." The classic adapter docs: "In case the connection to the Redis server is severed, the packets will only be sent to the clients that are connected to the current server." Connection state recovery: classic "NO", streams "YES (since version 0.1.0)". Measured in 3.4.
- Both: sticky sessions needed when HTTP long-polling is used; we have none because the spike uses websocket-only clients (docs "Using multiple nodes": "disabling HTTP long-polling").
- Redis is trusted infrastructure: "The Redis adapter assumes that Redis is part of the trusted internal infrastructure." Not authenticated or signed; keep Redis private.

### 3.2 Which Go library speaks Socket.IO v4 clients

| Library | Protocol | Redis adapter | Result with `socket.io-client` 4.8.4 |
|---|---|---|---|
| `zishang520/socket.io` v3.0.6 (2026-09-22) | "Aligned with the Socket.IO v4+ protocol"; client must be "4.x or higher". Client v4 speaks protocol revision 5. | yes: `adapters/redis/v3` has classic, sharded and streams adapters (source files `redis-adapter.go`, `sharded-adapter.go`, `streams-adapter.go`) | all checks pass (3.3) |
| `googollee/go-socket.io` v1.7.0 (2023-02-08) | README: "Current this library supports 1.4 version of the Socket.IO client." Repo: "This repo is archived." | none | connect fails, below |

googollee, one attempt per transport (`results-raw/legacy-googollee.json`):
- websocket: `connect_error`: "It seems you are trying to reach a Socket.IO server in v2.x with a v3.x client, but they are not compatible (more information here: https://socket.io/docs/v3/migrating-from-2-x-to-3-0/)".
- polling: `connect_error`: "server error". Raw `GET /socket.io/?EIO=4&transport=polling` answers 200 with an Engine.IO v3 framed body (`\u0000\u0007\t...0{"sid":"3",...}`), ignoring `EIO=4`. Stopped there, as asked.

zishang520 notes (observed): the README sends readers to a `docs` folder that holds only `UPGRADE.md`; handlers are `func(args ...any)` with type assertions (`args[0].(*socket.Socket)`, ack is the last argument cast to `socket.Ack`); `go list -m all` shows 46 modules for the Go spike. The Go server needed 197 lines against 68 for the TS server (same contract, includes the JWT validator and bench endpoint; gofmt style).

### 3.3 Checks 1 to 4 (all six candidates, same client)

| Check | ts-classic | ts-sharded | ts-streams | go-classic | go-sharded | go-streams |
|---|---|---|---|---|---|---|
| 1 S3: valid token connects (websocket; polling then upgrade) | yes; yes | yes; yes | yes; yes | yes; yes | yes; yes | yes; yes |
| 1 S3: rejected (no token, garbage, expired, no `exp`, wrong `aud`, wrong `iss`, wrong `typ`, `alg: none`; and expired over polling) | 9 of 9 | 9 of 9 | 9 of 9 | 9 of 9 | 9 of 9 | 9 of 9 |
| 2 room `area:1` only reaches room members (X,Y in room 1 got 1, room 2 got 0) | pass | pass | pass | pass | pass | pass |
| 3 F4 message emitted on B reaches client on A (and the reverse) | pass | pass | pass | pass | pass | pass |
| 3 cross-instance latency, one message (ms) | 2.72 | 2.98 | 2.81 | 2.53 | 1.73 | 1.92 |

- Rejection shape is the same everywhere: `connect_error` with `message: "unauthorized"` and `data: {code: "UNAUTHORIZED"}`; the socket is not retried.
- Negative control: `ts none` (no adapter) fails check 3: the client on the other instance received 0 messages. So the check can fail.
- A valid token with `areaId` of `x;drop` gets `{ok: false, error: "bad_area"}` on both servers. Authorisation of which areas a user may join is not implemented in the spike: any authenticated user can join any `area:<id>`. The app must check ownership in `subscribe`.

Check 4, server crash (SIGKILL) and restart 1 s later, client with default reconnection and `auth` as a function that mints a fresh token:

| What | Result (all 6 candidates) |
|---|---|
| Client reconnects by itself | yes; 1.4 to 3.5 s after the kill, 0.15 to 2.5 s after the server was back (client back-off 1 s base, random factor; same in TS and Go) |
| Rooms after reconnect | not restored: a message emitted to `area:1` after restart reached 0 clients unless the client emitted `subscribe` again |
| What the app must do | emit `subscribe` for every area in the `connect` handler (fires on every reconnect). With that handler the post-restart message arrived in all 6 |
| Token | `auth` as a function runs again on each reconnect. With a static `auth` object holding a token that expired, the reconnect ended with `connect_error: unauthorized` (all 6) |
| Live connection after the access token expires (15 min) | stays connected and still receives (all 6): the JWT is checked only at the handshake. To end sessions at expiry the app needs a timer or a re-auth event |

### 3.4 Connection state recovery (check 4 extension)

Client on A in `area:1`, A stopped, instance B emits to `area:1` while A is down, A restarted after 0.3 s, no `subscribe` in the client's `connect` handler. `connectionStateRecovery` enabled (2 min) on both instances.

| Adapter | A stopped with SIGTERM (graceful) | A killed with SIGKILL |
|---|---|---|
| ts-streams | `recovered=true`; missed message received; room kept | `recovered=false`; missed message lost |
| go-streams | `recovered=true`; missed message received; room kept | `recovered=false`; missed message lost |
| ts-classic, go-classic | `recovered=false`; missed message lost | `recovered=false` |

Docs say the same: classic "NO", streams "YES". The graceful stop must run `io.close()` (TS) or `io.Close` (Go) and wait; my first TS version called `process.exit` straight away and did not recover, so shutdown handling matters. Docs: "please be aware that the recovery will not always be successful", so the resubscribe handler stays needed.

### 3.5 Check 5: 1,000 clients, 50 rooms, 1 msg/s/room, 60 s (3 runs each, medians; [min, max] of the 3 runs)

Per-message numbers come from 60,000 deliveries per run. Times in ms.

| Candidate | Connect p50 | Connect p99 | Latency p50 | Latency p95 | Latency p99 | Lost / duplicates |
|---|---|---|---|---|---|---|
| ts-classic | 52.3 [45.8, 73] | 170 [140, 556] | 2.31 [2.28, 3.43] | 10.7 [10.5, 21.3] | 27.0 [24.7, 59.8] | 0 / 0 |
| ts-sharded | 66.3 [65.1, 74] | 154 [138, 215] | 3.20 [3.17, 3.28] | 10.9 [10.5, 13.3] | 22.7 [21.8, 30.5] | 0 / 0 |
| ts-streams | 50.3 [42.8, 68.6] | 219 [98, 357] | 3.74 [3.69, 5.20] | 13.7 [13.6, 30.8] | 24.6 [24.2, 127] | 0 / 0 |
| go-classic | 50.7 [34.4, 55] | 236 [80, 275] | 4.04 [3.58, 4.45] | 14.8 [11.0, 71.3] | 36.1 [21.0, 1360] | 0 / 0 |
| go-sharded | 40.4 [30.6, 68.7] | 214 [97, 309] | 3.82 [3.66, 3.99] | 11.2 [10.7, 14.0] | 20.4 [19.5, 34.3] | 0 / 0 |
| go-streams | 44.7 [41.8, 51.7] | 108 [107, 193] | 4.93 [4.52, 7.18] | 17.9 [16.5, 31.9] | 36.3 [33.6, 98.2] | 0 / 0 |

All 1,000 clients connected in every run (0 connect failures, 0 errors, 0 disconnects). Connect p50 is the time from `io()` to `connect` with 50 clients starting every 100 ms.

Server resources (per instance, medians; two instances each carry 500 clients):

| Candidate | RSS idle | RSS max | CPU, % of one core (A + B) |
|---|---|---|---|
| ts-classic | 93.9 MB | 111 MB | 3.6 + 3.6 |
| ts-sharded | 93.8 MB | 112 MB | 3.3 + 3.4 |
| ts-streams | 93.9 MB | 112 MB | 4.2 + 4.2 |
| go-classic | 17.6 MB | 56 MB | 4.3 + 4.2 |
| go-sharded | 18.1 MB | 62 MB | 4.3 + 4.2 |
| go-streams | 18.0 MB | 54 MB | 5.0 + 5.0 |

Is the load generator the bottleneck? No: it used 5.7 to 6.6 % of one core (medians) in every candidate. Its event-loop delay p99 was 12 to 17 ms (the monitor's resolution is 5 ms, so the floor is about 6 ms), but the maximum was 51 to 343 ms in single runs, so the host stalled the generator now and then. That is the likely cause of the tail outliers: go-classic run 1 had latency p99 1,360 ms with generator loop max 289 ms and load average 8.8 to 9.1; ts-streams run 3 had p99 127 ms with load 17.5 at the start. I did not prove the cause. Redis in Docker used 1.1 to 3.8 % CPU (`docker stats`, one sample mid-run).

P3 (proposed): 1,000 clients, broadcast p99 under 200 ms, API RSS under 512 MB. All 18 runs passed the RSS limit (largest 113.7 MB); 17 of 18 runs had p99 under 200 ms. The one miss is go-classic run 1 (1,360 ms), which coincided with a generator stall (above). Note: the 1,000 clients were split over two instances; one instance with 1,000 was not tested.

Headroom probe (10x message rate, 2 runs each, `results-raw/hr-*.json`): inconclusive. The machine was at load 13 to 20, the generator's loop stalled for 0.5 to 3.5 s in single runs, and latencies reached seconds for Go and up to 1.0 s p99 for TS. I do not use it as evidence. Server CPU at 10x was 15 % (TS) and 17 to 23 % (Go) of one core per instance, still far from a limit; no messages were lost in any run.

## 4. Repo health (from `docs/research/repo-health.md`, not remeasured)

| Repo | Issue first response (h, median / p90) | PR closure | Releases in window | Latest | Absence factor | Scorecard |
|---|---|---|---|---|---|---|
| socketio/socket.io | 131.6 / 1077.9 | 0.62 | 36 | 2026-12-18 | 1 (196 commits, 46 authors) | 6.7 |
| socketio/socket.io-redis-adapter | 479.9 / 3274.5 | 0.43 | 0 (tags) | 2024-03-13 | 1 (3 commits, 2 authors) | 4.7 |
| zishang520/socket.io | 10.9 / 24.1 | 0.94 | 11 | 2026-09-22 | 1 (145 commits, 6 authors) | 6.9 |
| googollee/go-socket.io | none | - | 0 | 2023-09-02 | ARCHIVED | 4.4 |
| coder/websocket (fallback, not used) | 12.9 / 879.9 | 0.54 | 3 | 2026-12-18 | 1 (23 commits, 9 authors) | not scanned |
| gorilla/websocket (fallback, not used) | 1774.8 / 4233.2 | 0.21 | 0 (tags) | 2024-06-14 | none | 3.9 |

The redis-adapter numbers are low activity, not abandonment (section 3.1). I did not fetch rows for `@socket.io/redis-streams-adapter` (repo-health has none): GitHub API shows pushed 2026-03-19, releases 0.3.0 (2026-02-09) and 0.3.1 (2026-03-12).

## 5. Data favors

- Shared JWT auth: no difference found. Both servers reject 9 of 9 bad tokens with the same error shape and accept the valid token over websocket and polling; the same validator rules work in jose and golang-jwt.
- F4 (2 instances through Redis): no difference found. All 6 candidates deliver across instances (1.7 to 3.0 ms for one message); the no-adapter control fails.
- C4 (`socket.io-client` v4): data favors `zishang520/socket.io` as the only one of the two Go libraries tested that works, because it connected, joined rooms, acked, broadcast and reconnected with client 4.8.4, while `googollee/go-socket.io` failed with "It seems you are trying to reach a Socket.IO server in v2.x with a v3.x client". The plain-WebSocket fallback was not needed.
- Adapter: data favors the streams adapter if the app wants server restarts without missed quakes, because only streams recovered the room and the missed message after a graceful restart (TS and Go, 3.4). For plain fan-out the three adapters did not differ in load (latency p99 overlap, 0 lost). Docs recommend sharded for new work; it needs Redis 7.0 (ran on 7.4.12).
- P3 load (1,000 clients): no difference found in latency or loss between TS and Go, or between adapters; every run lost 0 of 60,000 messages and p50 was 2.3 to 4.9 ms. TS classic had the lowest p50 (2.3 ms vs 3.2 to 4.9 ms), a gap of about 1 to 2.6 ms from 3 runs.
- Resources: data favors Go for memory: 54 to 62 MB per instance vs 111 to 113 MB for TS at 500 clients each (idle 17.6 to 18.1 MB vs 93.8 to 93.9 MB). CPU was low for both (3.3 to 5.0 % of one core per instance), with TS about 1 point lower.
- App work needed on either stack: resubscribe in the `connect` handler, `auth` as a function, a timer to drop sockets at token expiry, an ownership check in `subscribe`.

## 6. Open questions and limits

- The machine was busy (load average 4.9 to 20, one generator process). Tail latencies (p99 and above) are unreliable; medians of 3 runs, not the brief's 5 (the task asked for 3). Ranges overlap for p95 and p99.
- The load is light (1,000 deliveries/s); the headroom probe failed for lack of a quiet machine, so no capacity limit or CPU-per-message ranking is shown. Needs a quiet machine, a generator split over two processes, and 10 to 20 times the rate.
- Not measured: one instance with 1,000 clients, Redis restart (R4) or outage with the three adapters (docs describe it; unverified here), browser client, long-polling behind a load balancer (sticky sessions), Redis Cluster, ioredis vs node-redis (docs warn about the `redis` package: "problems restoring the Redis subscriptions after reconnection"), message size effects, `fetchSockets` or acks across instances.
- Cause of the p50 gap (TS classic 2.3 ms) is unknown.
- Order of work: the checks 1 to 4 batch ran before I added graceful shutdown and the `RECOVERY` switch to both servers. Check 4 kills with SIGKILL, so the shutdown path does not matter there; the load runs and the recovery runs used the final server code.
- `zishang520/socket.io`: one maintainer pattern (absence factor 1), thin docs (only `UPGRADE.md` in `docs/`); I did not read its source for protocol edge cases beyond what the checks exercised.
- Cross-instance latency was measured for a single message per candidate; clocks are the same machine.
