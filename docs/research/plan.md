# react-nestjs-boilerplate research plan (Step 0)

Written 2026-12-19. Status: waiting for owner approval. Nothing in Step 1 or later has started.

Goal of the phase: design and evidence for a reusable boilerplate (React frontend, TypeScript or Go backend) plus a demo app that uses all 12 required capabilities. The owner picks every library and the demo theme. This plan lists the questions, candidates, sources, experiments, metrics and cost per area.

Labels used below. "Verified 2026-12-19" means a page was fetched today. "To verify" means it comes from memory and Step 2 must check it against a primary source before anyone relies on it.

## 0. Ground rules for every area

- Sources: specs, official docs, source code, and GitHub/npm API data pulled by one script (`scripts/repo-health/`). Star counts and listicles are not evidence. Each claim gets an exact quote, URL and fetch date.
- Existing quotes in `orm-methodology.md` came through a summarising fetch tool, capped near 125 characters, not diffed against raw HTML. Step 2 re-fetches each source used in a decision and files a vault source note with checked quotes.
- Benchmarks: same machine (owner's Mac, record model, RAM, OS, Docker version), warm-up, at least 5 runs, median, p95, p99, spread between runs, memory, versions, committed scripts. Tools: autocannon or k6 for HTTP and WebSocket load, hyperfine for cold start, tinybench for micro operations, Testcontainers for Postgres, Mongo, SQLite and Redis.
- Repo health for every candidate: CHAOSS time to first response, issue resolution duration, change request closure ratio, release frequency, contributor absence factor (last 12 months), and OpenSSF Scorecard checks Maintained, Code-Review, Vulnerabilities, Security-Policy, Contributors.
- Output per area: `docs/research/<area>.md` with the table, numbers, and "data favors X because <observed result>".

## 1. Backend language and framework

Questions:
- Which framework gives HTTP + Socket.IO sharing one auth, rate limiting for the public API, and a structure a coding agent follows without help?
- What are throughput, p99 latency, memory and cold start for one JSON endpoint and one DB-backed endpoint?

Candidates. TS: NestJS, AdonisJS, Fastify, Hono, Express. Go: net/http (Go 1.22+ patterns), chi, echo, gin, fiber.

Primary sources: each framework's official docs (routing, middleware, validation, WebSocket, testing pages), Go 1.22 release notes on `ServeMux` patterns, source of each router.

Experiments:
- Spike `spikes/framework/<name>/`: `GET /health`, `GET /items/:id` (Postgres via the same driver), `POST /items` with validation, JWT middleware. Same contract tests for all 10.
- Load with autocannon at 1, 16, 64, 256 connections, 30 s each, 5 runs. Cold start with hyperfine (process start to first 200).
- Agent-friendliness trial (Step 2) on the top 2 frameworks.

Metrics: req/s, p50/p95/p99, RSS at idle and under load, cold start, LOC for the spike, number of files, plus repo health.

## 2. Data layer

Questions:
- Can one service and one test suite run on Postgres, SQLite and MongoDB with only the adapter changing? How many files and lines differ?
- What breaks on Mongo (transactions, migrations, relations)?

Candidates. TS full ORMs: MikroORM, TypeORM, Prisma (provider cannot come from env, two schemas needed; see ORM method note). TS two-adapter option: Drizzle or Kysely for SQL plus the official `mongodb` driver behind the repository interface. Go: sqlc, GORM, ent, bun (to verify each one's SQLite and Postgres support) plus the official mongo-go-driver behind the repository interface. Go having no single ORM for Postgres + SQLite + Mongo is to verify.

Primary sources: as in `orm-methodology.md` sections 1 to 3; Go library docs.

Experiments:
- Switch test: users + posts entities, CRUD, one relation, one transaction, run on all 3 DBs with `DB_TYPE`.
- Benchmark per metric list 4 to 11 in `orm-methodology.md`: median per operation with 250 warm-up rounds and interleaved order, p95/p99 at 16 and 64 concurrency, memory, cold start, pool size small and default.

Metrics: the 22-metric list in `orm-methodology.md` section 5.

## 3. Error handling

Question: how many lines and error paths does it take to turn an external API timeout into a typed API error response?

Candidates: Go `errors.Is`/`errors.As` with `%w` wrapping; TS exceptions plus framework exception filters; neverthrow; Effect.

Sources: Go blog "Working with Errors in Go 1.13", `errors` package docs, neverthrow README, Effect docs, NestJS exception filters docs (all to fetch).

Experiment: one spike per option in `spikes/errors/`. Same case: call the external API with a 2 s timeout, map timeout to `503 {code: "UPSTREAM_TIMEOUT"}`, other errors to 502. Count LOC, the number of error paths visible in the type signature, and whether the compiler flags an unhandled path.

## 4. WebSocket (Socket.IO)

Questions:
- Does the server share JWT auth with HTTP and scale across 2 instances through Redis?
- For Go, which library speaks Socket.IO protocol v5 (client v4)?

Candidates. TS: `socket.io` with `@socket.io/redis-adapter` (or the streams adapter). Go: googollee/go-socket.io, zishang520/socket.io (to verify protocol versions and last release for each). Fallback if no Go library passes: plain WebSocket in Go (coder/websocket, gorilla/websocket) with a different client, or a Node Socket.IO gateway beside a Go API.

Sources: Socket.IO protocol spec (github.com/socketio/socket.io-protocol), Socket.IO docs on the Redis adapter and middleware auth, each Go library's README and tags.

Experiments: spike each server against `socket.io-client` v4: connect with JWT, join room, broadcast across 2 instances via Redis. k6 or a Node script with 1,000 clients: connect time, message latency p50/p99, memory.

## 5. Queue and pub/sub (message-driven worker)

Questions: at-least-once delivery, retry with backoff, dead-letter, and running on Redis we already have (so it works whatever `DB_TYPE` is).

Candidates. TS: BullMQ, Redis Streams direct, NATS JetStream, pg-boss (Postgres only, so it conflicts with the DB switch; list for comparison). Go: asynq, Watermill (Redis Streams), NATS, River (Postgres only).

Experiments: produce 10,000 jobs, consume with 4 workers. Measure jobs/s, end-to-end latency p50/p99, behavior when a worker is killed mid-job (lost, duplicated, retried).

## 6. Scheduler (cron worker)

Question: how do we stop the same job running twice with 2 worker instances?

Candidates. TS: BullMQ job schedulers, `@nestjs/schedule`, croner. Go: robfig/cron, go-co-op/gocron (has distributed locker, to verify), asynq scheduler.

Experiment: 2 instances, a job every 10 s for 5 min. Count runs per tick (target exactly 1) and drift.

## 7. Cache

Candidates. TS: ioredis, node-redis. Go: go-redis, rueidis.

Experiment: tinybench GET/SET 1 KB values, pipeline of 100, against a Redis container. Cache-aside pattern for the external API with TTL and a stampede check (100 concurrent misses, count upstream calls).

## 8. HTTP client and resilience (external API)

Candidates. TS: built-in `fetch` (undici), ky, got; retry and circuit breaker with cockatiel. Go: `net/http` with context timeout, hashicorp/go-retryablehttp, failsafe-go.

Experiment: Toxiproxy in front of a fake upstream adding latency and resets. Check timeout fires, retry count and backoff, circuit opens. Measure added overhead per call.

## 9. Webhooks (outgoing and incoming)

Questions: signing, retries, idempotency.

Candidates: Standard Webhooks spec and its official libraries (TS and Go), Svix (hosted, compare only), our own HMAC code.

Sources: standardwebhooks.com spec, GitHub "Validating webhook deliveries" (verified 2026-12-19: header `X-Hub-Signature-256`, "you should use the HMAC-SHA256 algorithm").

Experiments: send with our signer, verify with the official Standard Webhooks verifier. Replay the same `webhook-id` and check one side effect only. Kill the receiver and check retries with backoff.

## 10. MCP server

Candidates: official TypeScript SDK `@modelcontextprotocol/sdk`, official Go SDK `modelcontextprotocol/go-sdk` (status to verify).

Sources: MCP specification at modelcontextprotocol.io, each SDK README and releases.

Experiment: a server with 2 tools (search, create) and 1 resource over Streamable HTTP and stdio. MCP Inspector connects and calls each tool. Measure lines of code and auth options for the HTTP transport.

## 11. Validation

Candidates. TS: zod, valibot, TypeBox, class-validator. Go: go-playground/validator, ozzo-validation.

Experiment: validate a 20-field payload, tinybench ops/s; check whether the schema also generates OpenAPI (links to area 15).

## 12. Auth (our own JWT + refresh)

Candidates. TS: jose, `@nestjs/jwt` with passport, better-auth (check fit for own-auth). Go: golang-jwt/jwt, lestrrat-go/jwx. Password hashing argon2id vs bcrypt.

Sources: RFC 7519 (JWT), RFC 8725 (JWT best practices), OWASP Password Storage Cheat Sheet.

Experiment: refresh token rotation with reuse detection, shared by HTTP and Socket.IO handshake. Hash timing per algorithm at OWASP settings.

## 13. Frontend

The owner already chose shadcn/ui + Tailwind. Open: build tool and router.

Candidates: Vite + React Router, Vite + TanStack Router, Next.js (compare only), TanStack Query for server state, typed client from OpenAPI (openapi-typescript + openapi-fetch, orval).

Experiment: dev server start, production build time, bundle size for a 3-page app with auth and a live Socket.IO view.

## 14. Testing, CI and containers

Candidates: Vitest vs Jest; Go `testing` + testify; Testcontainers (node and go); Playwright for e2e; GitHub Actions with `docker/build-push-action` and buildx cache to ghcr.io.

Experiment: one workflow builds and pushes one spike image to ghcr.io, then pulls it. Measure cold vs cached build time. This needs a GitHub repo and a push, so it waits for the owner's go-ahead.

## 15. Monorepo

Candidates: pnpm workspaces + Turborepo, Nx, moon, plus `go.work` for Go modules.

Sources: Turborepo and Nx "repository structure" docs, Go workspace docs.

Experiments: a repo with web, api, worker, mcp and a shared contracts package. Measure cold and cached build/test time, affected-only run after a one-file change, Docker build per app (pruned context). Decide how the frontend gets backend types: OpenAPI codegen from one spec shared by TS and Go.

## 16. API docs as code

Candidates. Code-first: NestJS Swagger, Go swaggo and huma, Fastify/Hono with zod-openapi. Spec-first: OpenAPI 3.1 file with oapi-codegen (Go) and openapi-typescript (TS). AsyncAPI 3 for Socket.IO events, OpenAPI 3.1 `webhooks` for webhooks, MCP tool JSON schemas. llms.txt or a docs index for agents.

Experiments: CI drift check fails when code and spec differ; Spectral lint passes; a fresh agent reading only the spec writes a correct client call.

## 17. Project structure

Sources first: go.dev "Organizing a Go module", NestJS modules docs, React docs, Turborepo/Nx structure docs. Community candidates: golang-standards/project-layout (note the Go team's view, to verify), bulletproof-react, Feature-Sliced Design, vertical slice architecture.

Experiment: the structure trial in Step 2. Feature-first vs layer-first, 3 tasks, 3 runs each.

## 18. Agent guidance files

Sources: Anthropic Claude Code memory docs (CLAUDE.md), agents.md. Decide what lives at the root and what lives per package. Measured through the agent-friendliness and structure trials.

## 19. Demo app themes (owner picks one)

Public APIs checked on 2026-12-19:
- USGS earthquake GeoJSON feeds: no key mentioned; "Updated every minute"; no rate-limit text on the feed page; https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php
- Open-Meteo: free tier "Less than 10'000 API calls per day, 5'000 per hour and 600 per minute"; "You may only use the free API services for non-commercial purposes"; key need not stated; https://open-meteo.com/en/terms
- Frankfurter: "You don't need an API key."; "There are no quotas. Requests are rate-limited to prevent abuse"; rates "published once or a few times a day"; https://frankfurter.dev/
- GitHub REST: "60 requests per hour" unauthenticated, "5,000 requests per hour" with a token; webhooks signed with `X-Hub-Signature-256` HMAC-SHA256; https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api

Incoming webhooks: USGS, Open-Meteo and Frankfurter send no webhooks. Themes A and B use a small "partner" service in docker compose that signs with Standard Webhooks. Theme C uses real GitHub webhooks, which need a public URL (a tunnel such as smee.io; GitHub's page does not cover local testing, so this is to verify).

### Theme A. Quake Watch (USGS)
1. Private REST: user saves watch areas (point + radius + min magnitude).
2. Public REST: recent quakes, rate limited.
3. Socket.IO: live push of new quakes in your areas.
4. Scheduler: poll the feed every minute.
5. Queue worker: match each new quake against all watch areas.
6. External API: USGS feed with timeout, retry, cache.
7. Webhooks: outgoing alert to the user's URL; incoming from the partner service (e.g. a "felt report").
8. MCP: tools "quakes near a place", "add watch area".
9. Redis cache: feed response and per-area results.
10. DB switch: users, areas, quakes, alerts.
11. API docs: OpenAPI for REST and webhooks, AsyncAPI for events.
12. CI, compose, agent files: same for all themes.
Strength: real data changes every minute, so live push and the scheduler show real work.

### Theme B. Weather Alert (Open-Meteo)
1. Private REST: user saves places and rules (rain > 10 mm, heat > 38 C).
2. Public REST: forecast per city, rate limited.
3. Socket.IO: live alert feed.
4. Scheduler: hourly forecast pull.
5. Queue worker: evaluate rules per place.
6. External API: Open-Meteo.
7. Webhooks: outgoing alert; incoming from the partner service.
8. MCP: "forecast for a place", "create rule".
9. to 12. Same pattern as Theme A.
Risk: the free tier is non-commercial only, so a product built from this demo would need a paid plan.

### Theme C. Repo Pulse (GitHub)
1. Private REST: user tracks repos.
2. Public REST: repo health scores (CHAOSS-style), rate limited.
3. Socket.IO: live events (new issue, release).
4. Scheduler: nightly stats pull.
5. Queue worker: process incoming GitHub events.
6. External API: GitHub REST (needs a free token for 5,000 requests per hour).
7. Webhooks: incoming are real signed GitHub webhooks; outgoing digest to the user's URL.
8. MCP: "health of repo X", "track repo".
9. to 12. Same pattern.
Strength: real signed incoming webhooks, and it reuses the repo-health script from this research. Risk: needs a token and a public tunnel for local webhooks.

Backup API: Frankfurter (no key, no quota) for a currency alert theme; data changes only a few times a day, so live push has little to show.

## 20. Cost and calendar

Run counts are estimates (guess), not measured. One subagent at a time. Sonnet medium for research and spikes, Opus medium for design.

Runs if every item stays in:
- Research per area (areas 1 to 18): 18 Sonnet runs.
- Repo-health script: 1 run, then reruns are cheap.
- Spikes and benchmarks for every candidate: about 60 candidates, about 30 runs if grouped per area.
- Agent-friendliness trial: 2 to 3 frameworks, 1 run each, about 3 runs.
- Structure trial: 2 layouts x 3 tasks x 3 runs = 18 runs, plus 2 skeleton builds.
- API docs trial: about 3 runs.
- Steps 1, 3, 4: about 4 Opus runs.
- Total: about 80 runs.

Calendar (14 days, 2026-12-19 to 2027-01-02), full scope:
- 12-19 to 12-20: approval, Step 1 quality goals, repo-health script.
- 12-21 to 12-23: research per area (no spikes).
- 12-24 to 12-28: spikes and benchmarks.
- 12-29 to 12-30: agent-friendliness and API docs trials.
- 12-31 to 01-01: structure trial.
- 01-02: Step 3 gate.
Full scope leaves no slack and Step 4 lands after the deadline (guess).

Proposed cuts, owner decides:
- Benchmark speed only where it matters: framework, data layer, WebSocket, queue. For cache, HTTP client, validation, auth, scheduler, use docs, repo health and a correctness spike only. Saves about 15 runs.
- Agent-friendliness trial on the top 2 frameworks, not 3.
- Structure trial on the leading stack only (as written), 3 runs per task kept.
- Defer the GHCR push spike until a GitHub repo exists.

## 21. Owner decisions needed at this gate

- Demo theme: A, B or C.
- Which cuts in section 20 to accept.
- `git init` for `<repo>` (it is not a git repo now; Step 2 needs committed scripts).
- Vault source notes: file them in Step 2 after re-fetching with checked quotes, not now from the summarised quotes.

## 22. Owner decisions (2026-12-19)

- Demo theme: Quake Watch (Theme A).
- Scope: cuts accepted. Speed benchmarks only for framework, data layer, WebSocket and queue. Agent-friendliness trial on the top 2 frameworks. GHCR push spike waits for a GitHub repo.
- Repo: `git init` done in `<repo>`. No remote.
- Source notes: filed in Step 2 after re-fetching and checking quotes.
- Pace: one subagent at a time, no rush. ego-browser is allowed for pages WebFetch can't read.
- 2026-12-20: the team moves to SQLite as the main database, plus MongoDB. Rank data-layer options by SQLite + Mongo first. Migrations matter. Postgres stays in the test matrix unless the owner drops it.
- 2026-12-20: the team does not use Postgres. Drop it. The data layer switches between SQLite and MongoDB only. New spikes use SQLite (and Mongo where the area needs a DB).
- 2026-12-20: owner criterion: the data layer must be ONE library covering SQLite and MongoDB with good DX; two-adapter setups (Kysely/Drizzle + mongodb driver) are too much work. Added a focused spike: MikroORM, Prisma, Deepkit ORM (TS) and upper/db (Go).
- 2026-12-20: owner clarified: the app uses ONE database at a time. SQLite is the daily DB; MongoDB is a possible future move. The ORM must allow the switch with no logic-code change. Weight SQLite numbers first; measure switch cost and data move.
- 2026-12-20: owner reframed the data layer: each service picks SQLite or MongoDB; one ORM for the whole system (upkeep, onboarding, type safety); switching a service's DB later is rare and may need schema rewrite and data move. Performance matters. Owner leans to Prisma; asked for counter-arguments and measurement. Next spike: Prisma 8 rc on SQLite and Mongo vs Prisma 7, Prisma 6 and MikroORM.
- 2026-12-20: OWNER PICK: data layer = Prisma (type safety, onboarding, company-backed; MikroORM: one person makes 73% of commits). Version (Prisma 7 for SQLite + 6 for Mongo now, or Prisma 8) waits for docs/research/prisma8.md.
- 2026-12-20: OWNER PICK: demo theme changes from Quake Watch to a Bangkok weather app (wind, rain, temperature, humidity, PM2.5 and other pollutants). APIs checked by the main session on 2026-12-20, all keyless: Open-Meteo Forecast (`api.open-meteo.com/v1/forecast`, 15-minute current data), Air4Thai (`air4thai.pcd.go.th/services/getNewAQI_JSON.php`, 183 stations, 59 in Bangkok, hourly, JSON needs non-strict parsing, no published license), Open-Meteo Air Quality (`air-quality-api.open-meteo.com/v1/air-quality`, model data), RainViewer radar tiles (optional, attribution required, personal/educational use). All free tiers are non-commercial. TMD APIs need a uid/ukey with no documented signup, so they are left out. Earlier Quake Watch spikes stay valid as patterns (resilience, websocket, queue); Step 4 maps the 12 capabilities to the new theme.
- 2026-12-20: OWNER PICK: backend = TypeScript, NestJS with the Fastify adapter (framework.md, trials.md).
- 2026-12-20: OWNER PICKS: Prisma 7 (SQLite services) + Prisma 6 (Mongo services), boilerplate shows both; folders follow NestJS modules; errors = NestJS exceptions + exception filters; queue/scheduler = BullMQ. Router: owner likes file-based routing; spike React Router framework mode (fs-routes) vs TanStack Router file-based before picking.
- 2026-12-20: OWNER: JWT + refresh is not required (quality goal S2 to be rewritten for sessions if Better Auth is picked). Password hash = argon2id. Spike Better Auth with NestJS + Fastify + Prisma 7/6.
