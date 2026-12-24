# react-nestjs-boilerplate quality goals (Step 1)

Written 2026-12-19. Status: proposed. Rewritten 2026-12-20 for the domain-agnostic decision (ADR-0040). Targets marked "proposed" are starting values chosen before any measurement; Step 2 numbers may move them, and the owner signs them off at the Step 3 gate.

Model: ISO/IEC 25010:2023 product quality, 9 characteristics (source: https://iso25000.com/en/iso-25000-standards/iso-25010, pages 1 and 2, fetched 2026-12-19). Each goal is written as a scenario: what happens, under which conditions, and the number that says pass or fail. Every scenario names the test or experiment that checks it, so a goal with no check is not a goal.

Context: react-nestjs-boilerplate is a boilerplate. Its users are (1) the owner starting a new project, (2) coding agents that extend it, (3) end users of whatever app is built on it. Capabilities are shown by examples on one resource, `tasks` (`docs/spec/SPEC.md`).

Goals about inbound webhooks and a second api process wait until those parts are built (`spikes/example-need/README.md`).

## Priority

1. Maintainability. The main reason the boilerplate exists is to be extended fast, by people and agents.
2. Flexibility. The DB switch and replaceable parts are the core requirement.
3. Security. There is a public API, incoming webhooks and our own auth.
4. Reliability. Workers, the scheduler and webhooks run without a person watching.
5. Compatibility. One contract shared by TS, Go, the React app and agents.
6. Performance efficiency. It must be good enough, not the fastest; it decides between candidates only when the gap is large.
7. Interaction capability. Matters for the example UI and for the docs agents read.
8. Functional suitability. Covered by the 12 capabilities and the Step 4 acceptance tests.
9. Safety. Not applicable: no physical harm is possible from this software. Listed so its absence is a decision, not a gap.

## Scenarios

### Maintainability (modularity, analysability, modifiability, testability)

- M1. A fresh Sonnet agent, given only the repo and its CLAUDE.md/AGENTS.md, adds a new REST endpoint with a test. Pass: success in at least 2 of 3 runs, zero edits in the wrong folder, all tests green. Check: structure trial (Step 2).
- M2. Same agent adds a new queue job. Pass as M1. Check: structure trial.
- M3. Same agent fixes a seeded bug. Pass: fixed in at least 2 of 3 runs, reads 10 files or fewer before the first correct edit (proposed). Check: structure trial.
- M4. Adding an entity to one service touches at most 4 files plus one migration on SQLite: the Prisma model, `<feature>.repository.ts`, `<feature>.prisma-repository.ts`, and the module binding. It changes 0 controllers and 0 unrelated services. Check: count files in the diff of a sample "add `Favorite`" change. (Rewritten 2026-12-20 per SPEC.md section 7, accepted by the owner.)
- M5. The full test suite runs locally with one command and finishes in 5 minutes or less on the owner's Mac (proposed). Check: CI and local run timing.
- M6. Each package (web, api, events, mcp, schemas, nest-common) builds and tests on its own. Pass: affected-only CI after a one-file change runs only that package and its dependents. Check: monorepo spike.
- M7. After the README steps "Remove the examples", build, typecheck, lint and test exit 0. Check: by hand on a copy of the repo when an example is added; no CI job. (Proposed 2026-12-20, SPEC.md section 9.)

### Flexibility (adaptability, replaceability, installability, scalability)

- F1. Each service's full test suite passes on its own database: api on a SQLite file, events on a `mongo:8` replica set in Testcontainers. 0 imports of one app's Prisma client from another app (lint rule, 0 hits). Check: integration suite per app plus Oxlint. (Rewritten 2026-12-20 per SPEC.md section 7, accepted by the owner.)
- F2. Replace one library behind an interface (for example the cache client or the HTTP client). Pass: changes stay inside one adapter folder. Check: count files touched in a spike swap.
- F3. A new project starts from the boilerplate. Pass: clone, copy `.env.example`, `docker compose up`, and the examples work in 10 minutes or less on a clean machine with Docker (proposed). Check: timed run in a fresh checkout.
- F4. Run 2 instances of the API and 2 of the worker. Pass: a Socket.IO message reaches clients on both API instances; each scheduled job runs exactly once per tick. Check: WebSocket spike and scheduler spike.

### Security (confidentiality, integrity, authenticity, accountability, resistance)

- S1. A request to a private endpoint without a valid access token. Pass: 401, no data in the body. Check: contract test on every private route, generated from the OpenAPI file.
- S2. A session ends at sign-out: the saved cookie returns 401 at 0 s and at 5 s. A reused MCP refresh token returns 400 `invalid_grant`. An MCP access token returns 401 once its life (owner pick, at most 1 h) has passed. Check: integration tests in section 6 (F2, F9). (Rewritten 2026-12-20 per SPEC.md section 7, accepted by the owner.)
- S3. A Socket.IO connect without a valid token. Pass: the handshake is rejected. Check: `apps/api/src/live/live.gateway.test.ts`.
- S4. An incoming webhook with a bad signature, an old timestamp, or a repeated `webhook-id`. Pass: rejected or ignored, no side effect. Check: webhook spike against the Standard Webhooks verifier.
- S5. A client sends more than the public API limit. Pass: 429 with a `Retry-After` header; other clients are not affected. Check: load test on the public route.
- S6. Passwords are stored with argon2id or bcrypt at OWASP settings. Pass: no plain or fast-hashed password in any DB. Check: auth spike test.
- S7. No secret in git. Pass: a secret scanner in CI finds nothing. Check: CI step.

### Reliability (faultlessness, availability, fault tolerance, recoverability)

- R1. The holiday API (example E2) times out or returns 5xx. Pass: the call times out within the set limit, retries with backoff, the API returns cached data or 503, and no request hangs. Check: `holidays.test.ts`.
- R2. A worker is killed during a job. Pass: the job runs again and completes; no job is lost; side effects stay single because handlers are idempotent. Check: queue spike kill test.
- R3. A webhook receiver is down. Pass: outgoing deliveries retry with backoff and succeed after it comes back. Check: webhook spike.
- R4. Redis restarts. Pass: the API keeps serving (cache miss path), workers reconnect without a manual restart. Check: compose restart test.
- R5. A restart of any container. Pass: `docker compose` brings it back and health checks pass. Check: compose test.

### Compatibility (interoperability, co-existence)

- C1. Go is dropped. New wording: the web client and the MCP server agree with the committed specs. The orval client compiles against `openapi.json`, every Socket.IO payload in the tests validates against `asyncapi.yaml`, and MCP Inspector lists every tool with its schema. Check: typecheck, contract tests, Inspector run. (Rewritten 2026-12-20 per SPEC.md section 7, accepted by the owner.)
- C2. The React app's API client comes from the OpenAPI file. Pass: changing a response field without updating the spec fails CI. Check: API docs drift check.
- C3. MCP Inspector connects to the MCP server and calls every tool. Check: MCP spike.
- C4. `socket.io-client` v4 works with the chosen server. Check: WebSocket spike.

### Performance efficiency (time behaviour, resource utilization, capacity)

All numbers are proposed and get replaced by measured baselines in Step 2.
- P1. `GET /v1/public/holidays?year=2027` with a warm cache at 64 connections: p99 under 50 ms on the owner's Mac. autocannon, 30 s, 5 runs, median of the p99s. The throttler is disabled for this run only. (Proposed 2026-12-20, SPEC.md section 9; replaces the weather wording the owner accepted the same day.)
- P2. Private DB-backed read at 64 connections. Pass: p99 under 100 ms on each DB. Check: framework and data layer benchmarks.
- P3. 1,000 Socket.IO clients connected. Pass: broadcast latency p99 under 200 ms, API RSS under 512 MB. Check: WebSocket load test.
- P4. A reminder reaches the open tasks page within about 60 s after the task enters the reminder window (scheduler every 60 s, plus push). Check: SPEC.md E4 "Reminder appears in the open page". The parts after the scan were measured at p99 19 ms on the earlier demo (two-services.md 2.5). (Proposed 2026-12-20, SPEC.md section 9; replaces the weather wording the owner accepted the same day.)
- P5. Each image under 200 MB to pull, compressed (proposed). Measured 2026-12-24 on arm64: web 23 MB, server 297 MB, so server misses it. The Prisma CLIs, clients and engines of two major versions are its largest part. Check: `docker images`, content size.

### Interaction capability (learnability, self-descriptiveness, user assistance)

- I1. Every public and private route, Socket.IO event, webhook and MCP tool appears in a committed spec (OpenAPI 3.1, AsyncAPI 3, MCP schemas). Pass: Spectral lint passes, and a fresh agent reading only the spec writes a correct client call. Check: API docs trial.
- I2. Root CLAUDE.md and AGENTS.md stay short (under 150 lines each, proposed) and point to per-package files. Check: line count in CI.
- I3. Web UI keyboard and screen-reader basics: each page passes an axe scan with zero serious issues. Check: Playwright + axe in Step 4.

### Functional suitability

- FS1. Each of the 12 required capabilities maps to at least one example or core feature and one acceptance test. Check: Step 4 spec table.

## Open points for the owner

- The proposed numbers (P1 to P5, M3, M5, F3, I2) are guesses until Step 2 measures a baseline.
