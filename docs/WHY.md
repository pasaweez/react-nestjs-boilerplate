# Why we chose this stack

This document explains each technology pick in `react-nestjs-boilerplate`: what question it answered, what we compared, what we measured or read, and what we gave up. It is written as a short literature review. Every claim points to a report in `docs/research/` or a decision record in `docs/adr/`, and to the external page when the report quotes one.

## What the boilerplate is

- A domain-agnostic NestJS + React monorepo. Capabilities are shown by small examples on one resource, `tasks`, that you can delete (`README.md`, "Remove the examples").
- Built: private REST, public rate-limited REST, an external API client, live updates over Socket.IO, webhooks out, MCP, queue and scheduler, a database per service, API docs, and CI with compose and agent files.
- Picked and measured, but not built: the circuit breaker, the Redis cache, the Socket.IO adapter for a second api process, and inbound webhooks (`spikes/example-need/README.md`). The sections below still explain those picks.
- Architecture: `docs/design/DESIGN.md`. Decisions: `docs/adr/` (38 accepted, ADR-0037 proposed). Index of every pick with its evidence: `docs/research/decisions.md`.

## Method

- Each pick was either tested in a throwaway spike or rests on primary sources (official docs, specs, RFCs, package source). Most picks have both.
- A spike runs every candidate against the same contract (the same HTTP routes, the same failure cases, the same data), then records pass/fail counts, compile errors, lines of code and timings.
- Repo health (issue response times, PR closure ratio, releases, absence factor, OpenSSF Scorecard) comes from one script run on 2026-12-20: `docs/research/repo-health.md`.
- All timings were measured on one Apple M3 laptop (16 GB) while other programs and agents were running. Load averages in the reports range from about 4 to over 100. Treat every timing as indicative. Pass/fail results and compile results do not depend on load.
- The owner made each final pick. Where the owner's reason was not in the data (for example "the team already uses it"), this document says so.

## 1. Backend language and framework

Question: which language and HTTP framework should the backend use?

Candidates: NestJS (Express and Fastify adapters), AdonisJS, Fastify, Hono, Express 5; Go net/http, chi, echo, gin, fiber (`docs/research/framework.md` section 1).

Evidence:
- All 10 frameworks passed the same 11-test HTTP contract after small fixes (`docs/research/framework.md` 3.1).
- Go started in 29 to 33 ms; TypeScript frameworks took 301 to 1054 ms, and NestJS was the slowest (901 ms Fastify adapter, 1054 ms Express adapter) (`docs/research/framework.md` 3.2).
- Go used about 4 to 10 times less memory and started about 10 to 35 times faster than Node (`docs/research/framework.md`, reviewer notes).
- Request speed did not rank frameworks. A rerun on a quieter machine gave NestJS-Fastify 18 to 20k req/s and NestJS-Express about 15k req/s on `/health`, where the main run had recorded 8.0k for NestJS-Fastify. Rows measured at different times cannot be ranked (`docs/research/framework.md`, reviewer notes).
- Only NestJS and AdonisJS docs define a layout, a module system, dependency injection and test helpers. Fastify, Hono, Express and every Go option define neither layout nor DI (`docs/research/framework.md` 3.6; quotes in `docs/research/sources/framework.md`, for example https://github.com/nestjs/docs.nestjs.com/blob/HEAD/content/modules.md).
- NestJS ships official packages for OpenAPI (`@nestjs/swagger`), Socket.IO and rate limiting (`@nestjs/throttler`) (`docs/research/framework.md` 3.6).
- Repo health: nestjs/nest has a median first issue response of 2.8 h, PR closure ratio 0.98, 57 releases in 12 months, Scorecard 8 (`docs/research/framework.md` section 4).
- Why TypeScript over Go: the project wants one data library for SQLite and MongoDB. The Go library that covers both, upper/db, has no MongoDB transactions (`ErrNotSupportedByAdapter`), no migration tool and no relation loading (`docs/research/data-layer-onelib.md` section 5).
- An agent trial gave 18/18 successful runs over three skeletons (feature-first, layer-first, NestJS), with no difference between them (`docs/research/trials.md` section 5).

Pick: TypeScript, NestJS 12 with the Fastify adapter (ADR-0002, ADR-0003).

Rejected and why:
- Go: faster start and less memory, but no single data library for both databases.
- Hono, Fastify, Express: they leave layout and DI to each team.
- AdonisJS: it defines structure like NestJS, but its docs have no OpenAPI or WebSocket page (`docs/research/framework.md` 3.6), and its repo health is weaker (first issue response 21.8 h, Scorecard 6.1).

Trade-offs: NestJS has the slowest cold start of all candidates. The framework benchmark used Postgres for its database routes, and Postgres was later dropped from the project, so those numbers say nothing about SQLite or MongoDB.

### Error handling

Question: plain exceptions, or typed errors (Effect, neverthrow)?

Evidence (`docs/research/resilience.md` 3.3 and section 5):
- With exceptions, `tsc` did not flag a new error kind that the HTTP mapper forgot (exit 0, no message).
- Effect refused to compile in that case (`TS2322`), but only when the handler had a type annotation. neverthrow refused (`TS2345`) only with a hand-written `assertNever`.
- neverthrow health is weak: PR closure 0.06, last release 2025-02-21 (`docs/research/resilience.md` section 4).

Pick: NestJS exceptions and exception filters (ADR-0005). Reason: it is the framework's own pattern and is easier for new developers.

Trade-off, stated plainly: the data favors Effect on compile-time safety. We chose exceptions for onboarding, and accept that a forgotten error mapping shows up as a 500 at run time, not as a compile error.

## 2. Data layer and databases

Question: which databases, and one data library for all services?

Scope set by the owner: no Postgres (the team does not use it); each service uses SQLite or MongoDB; one data library across the system (ADR-0006).

Candidates: Prisma, MikroORM, TypeORM, Deepkit, and hand-written repositories (Kysely for SQLite plus the MongoDB driver) (`docs/research/decisions.md`; `docs/research/data-layer.md`, `data-layer-onelib.md`, `data-layer-migrations.md`, `mikroorm-perf.md`, `repository-pattern.md`).

Evidence:
- TypeORM: a MongoDB transaction did not roll back ("doc present after thrown transaction: YES"), and relation loading returned no user with no error (`docs/research/data-layer.md` 3.4 and reviewer notes).
- Deepkit: on TypeScript 7.1.2 its type reflection printed `[]` with no error, so the ORM silently has no field information. It worked on TypeScript 6.0.3 (`docs/research/data-layer-onelib.md`, reviewer notes).
- SQLite speed, one connection (`docs/research/data-layer.md` 3.2; same figures in `repository-pattern.md`):

| SQLite, median µs | Kysely (hand-written) | Prisma 7 | MikroORM |
|---|---|---|---|
| getById | 88 | 204 | 321 |
| list recent 200 | 338 | 816 | 1,489 |
| tx user + area | 334 | 874 | 679 |

- MongoDB speed: the raw driver was fastest, then MikroORM, then Prisma 6 (getById 1,231 to 1,379, 1,776 and 2,278 µs) (`docs/research/repository-pattern.md`, citing `data-layer.md`).
- MikroORM's slowness on SQLite is ORM work, not the database: the driver was 28% to 31% of CPU samples against 79% to 82% for plain Kysely. Its fast path (`em.getKysely()`) matched plain Kysely but does not exist on the MongoDB EntityManager (`docs/research/mikroorm-perf.md` section 6).
- MikroORM wins on effort: one repository file served all databases, and it generated SQLite migrations, including a rename, with 0 hand-edited lines. Prisma generated every rename as drop-and-add, which failed on 1,000 seeded rows (`docs/research/data-layer.md` section 5; `docs/research/data-layer-migrations.md` section 5).
- Hand-written repositories: fastest and lowest memory, but two query APIs, and the MongoDB driver did not flag a wrong field name in a filter or a `$set` at compile time (`docs/research/repository-pattern.md`).
- Compile-time safety: a wrong field name in a filter failed to compile in both Prisma and MikroORM (`docs/research/data-layer-onelib.md` section 5).
- Repo health: mikro-orm has absence factor 1 (1,718 commits, 96 authors); prisma/orm has absence factor 1 (6,000 commits, 50 authors, capped by the script), PR closure 0.93, 2,654 open issues (`docs/research/repo-health.md`).

Pick: Prisma (ADR-0007). The owner's reasons: type safety, onboarding, and a company behind it.

Rejected and why:
- TypeORM: failed MongoDB rollback and relation loading.
- Deepkit: does not work on the TypeScript version in use.
- MikroORM: the best migration generator and the shortest shared code, but slower than Prisma on SQLite in this harness. `docs/research/decisions.md` and ADR-0007 also say one person made 73% of MikroORM's commits in 12 months. No report in `docs/research/` contains that figure; `repo-health.md` shows only absence factor 1.
- Hand-written repositories: fastest, but weaker type checks on MongoDB and two APIs to learn.

Trade-offs: Prisma was the slowest candidate on MongoDB. Prisma renames need a one-line hand edit of the generated SQL. MongoDB needs a replica set, even in development (see section 9).

### Prisma 7 for SQLite, Prisma 6 for MongoDB

Question: one Prisma version for both databases?

Evidence:
- Prisma 7 has no MongoDB support. The docs say: "In the meantime, please use Prisma ORM v6.19 (the latest v6 release) when working with MongoDB." (`docs/research/data-layer-onelib.md` 3.7; https://www.prisma.io/docs/orm/core-concepts/supported-databases/mongodb).
- Pinning Prisma 6 for both: Prisma 6 was 1.5x to 3.2x slower than Prisma 7 on all six SQLite operations, and it still needs two schema files (`provider = env(...)` and two datasources are rejected) (`docs/research/data-layer-onelib.md` 3.7).
- One Prisma major per workspace package works: each deployed app loaded its own client (7.10.1 on SQLite, 6.19.3 on MongoDB) with no copy step. The setup needs `allowBuilds` in `pnpm-workspace.yaml`, `pnpm deploy --legacy`, and a `pnpm install` after deploy (`docs/research/two-services.md` 2.1; ADR-0029).

Prisma 8 (checked after the pick, `docs/research/prisma8.md` section 5 and reviewer notes):
- The rc.29 MongoDB package has no transaction API. Prisma's bundled docs say "`@prisma/orm-mongo/runtime` does not expose `db.transaction(...)`."
- On SQLite, Prisma 7's medians were 0.36 (list recent 200) and 0.54 (transaction) of Prisma 8's in the same runs.
- 110 breaking-change entries between rc.21 and rc.29; the stated GA window ("within four to eight weeks" from 2026-09-11) has passed.
- In Prisma 8's favor: it was the only candidate that generated MongoDB migrations (`$rename`, `$unset`).

Pick: Prisma 7 for SQLite services and Prisma 6 for MongoDB services; move to Prisma 8 when it is stable (ADR-0008, ADR-0029).

### Repository interface

Pick: one repository interface per module, bound by a Symbol token, with one Prisma implementation and no base class (ADR-0027). Evidence: a test swapped in an in-memory fake with `overrideProvider`, and a class missing an interface method failed `tsc` with TS2420 (`docs/research/two-services.md` section 2).

## 3. Validation, API docs and MCP

### Validation

Question: class-validator, nestjs-zod, or zod through the NestJS 12 built-in Standard Schema pipe?

Evidence (`docs/research/validation-nest.md` section 5):
- zod (both variants) rejected 26/26 invalid payloads with the right field path. class-validator needed an extra `@IsDefined()` per nested object (24/26 without it) and reported one path wrongly (25/26).
- One zod schema, shared by the React form and the API, gave the same verdict as the API on 27/27 payloads. The class-validator DTO could not be bundled for the browser (`Could not resolve "path"`). Cost: 98.7 KB gzip against 21.7 KB.
- Speed: zod variants were faster in 5 of 5 interleaved runs. The report measured about 2,350 req/s for the built-in pipe, 2,304 for nestjs-zod and 1,284 for class-validator (valid payload), at load average 48 to 96, and says the size of the gap is unreliable (`docs/research/validation-nest.md` 3.5).
- nestjs-zod 5.6.0 needs `--legacy-peer-deps` or `overrides` on Nest 12, and its Nest 12 issues are open. The built-in `StandardSchemaValidationPipe` ships in `@nestjs/common` 12.7.3 (`docs/research/sources/validation-nest.md`, https://github.com/BenLorantfy/nestjs-zod/issues/471).

Pick: zod through the NestJS 12 Standard Schema pipe, with the schemas in a shared package that has no Nest imports (ADR-0014, ADR-0034).

Trade-offs: nestjs-zod gives better errors (a `code` and a path array) and named OpenAPI schemas (3 against 0). We chose no extra package and no peer risk over those. Cross-field rules and the https-only rule do not reach OpenAPI in any variant.

### API docs

Question: spec-first or code-first OpenAPI, and which docs UI?

Evidence:
- `@nestjs/swagger` emits OpenAPI 3.1.0 with `setOpenAPIVersion('3.1.0')`. Spectral's default ruleset gave 0 errors and 0 warnings once operationId, descriptions, servers and a contact email were added (`docs/research/mcp-apidocs.md` 3.3).
- A drift check (regenerate the spec, diff it against the committed file) printed OK, then DRIFT with exit 1 on a changed field, then OK after revert (`docs/research/mcp-apidocs.md` 3.3).
- Swagger UI and Scalar both rendered the document on Fastify; Scalar needs `withFastify: true`, and its try-it returned the app's real 400 body (`docs/research/validation-nest.md` section 5).

Pick: code-first `@nestjs/swagger` with OpenAPI 3.1, a spec drift check in CI, and Scalar as the docs page (ADR-0015).

### MCP server

Question: which SDK for the MCP server?

Evidence (`docs/research/mcp-apidocs.md` section 5):
- The official TypeScript SDK passed MCP Inspector 5/5 on stdio, Streamable HTTP, and HTTP with a bearer token.
- It was the only SDK that rejected `lat=200` itself, through its zod schema. It took 77 lines against 157 and 158 for the two Go options.
- Spec revision used: 2026-07-28 (https://modelcontextprotocol.io/specification/2026-07-28/changelog).

Pick: the official MCP TypeScript SDK as a separate server (ADR-0024). The Go SDK and mcp-go were only relevant if the backend had been Go.

## 4. Frontend API client

Question: how does the React app get a typed client from the OpenAPI spec?

Candidates: openapi-typescript + openapi-fetch, orval, @hey-api/openapi-ts (`docs/research/tooling.md` section 5).

Evidence:
- openapi-typescript is in maintenance mode, with no more updates, including security patches, per its maintainer (https://github.com/openapi-ts/openapi-typescript/issues/2874; `docs/research/sources/tooling.md`).
- orval and hey-api both failed `tsc` on a wrong field. orval: 833 B client layer, 2.4 s to generate, PR closure ratio 1, absence factor 9 (`docs/research/tooling.md` section 5).
- orval's TanStack Query output: `tsc` caught 3 of 3 wrong cases and a renamed response field; 4 of 4 runtime tests passed against a real NestJS 12 + Fastify server (`docs/research/orval-query.md`).
- With the fetch client, a 4xx does not throw: the mutation resolves with `status: 401` and `isError` stays false (`docs/research/orval-query.md` Results 3).
- orval's generated zod agreed with the backend schema on only 29/36 inputs (31/36 with `strict`), because cross-field and https-only rules cannot be expressed in OpenAPI (`docs/research/orval-query.md` Results 4).

Pick: orval TanStack Query hooks with a mutator that throws on non-2xx; forms import the shared zod schema, not orval's zod output (ADR-0016).

Weak point: hey-api was not tested with its TanStack Query plugin, so orval against hey-api is not fully settled by data.

## 5. Authentication

Question: build auth by hand (JWT + refresh with jose), or use a library? The owner's requirements: 2FA, passkeys and social login; JWT + refresh is not required.

Evidence (`docs/research/better-auth.md` section 5):
- Better Auth passed 37/37 core checks on Fastify and Express, each with SQLite (Prisma 7) and MongoDB (Prisma 6). A browser run passed 22/22, extras 8/8, MCP 26/26 and JWKS 5/5. The hand-written jose spike covered only tokens: no users, sign-up, cookies, origin check or rate limit.
- 2FA (TOTP and backup codes), passkeys and OIDC social login are each one plugin line, and each passed.
- Sign-out and session revoke worked at once with the cookie cache off; jose access tokens stay valid until they expire.
- Cost: the Better Auth guard's p50 was 42 ms against 2 ms for jose at 16 connections, at load average 19 to 45 (indicative).
- Risk: the community NestJS integration has one author with 83% of commits. Better Auth itself has 386 authors in 12 months.

Pick: Better Auth with a thin in-house Nest guard, to avoid depending on the single-maintainer integration (ADR-0013). The guard is default-deny: routes are private unless marked `@Public()`, with `/v1/public`, `/v1` and `/internal` prefixes (ADR-0030). A spike read 43 routes from the live router: 0 were public by accident, and public routes made 0 session lookups (`docs/research/two-services.md` section 2).

Gateway: api is the only auth gateway; the MCP server checks OAuth tokens with api's JWKS and checks API keys through `/internal`. The internal hop measured 2.09 ms p50 (`docs/research/two-services.md` section 2; ADR-0031).

### Hardening settings (ADR-0039)

Tested in `docs/research/sec-hardening.md` section 4 on Better Auth 1.7.31:
- Cookie cache off: a signed-out cookie got 401 at once; with the cache on, the same cookie still got 200 at 5 s.
- Refresh token reuse window 0: a reused refresh token got 400 `invalid_grant` (RFC 9700 4.14.2, https://www.rfc-editor.org/rfc/rfc9700).
- MCP access token life: with a 60 s test value, `/mcp` returned 401 at 61 s.
- Dynamic client registration off: `/oauth2/register` returned 403.
- TOTP replay: by default the library accepted 40 of 40 replayed codes; RFC 6238 says the verifier "MUST NOT accept the second attempt". A 14-line hook rejected 40 of 40.

Trade-off: the TOTP hook uses internal Better Auth APIs, so an update can break it; the trial script is its regression test.

### Password hashing

Evidence (`docs/research/security.md`):
- argon2id at the OWASP minimum (m=19456, t=2, p=1) with `@node-rs/argon2` had a run-median of 42.1 ms (31.2 to 52.1 across runs, loaded machine).
- `bcrypt` and `bcryptjs` silently truncate at 72 bytes: a hash of a 72-byte password verified a 73-byte one.
- Better Auth stored `$argon2id$v=19$m=19456,t=2,p=1$...` through its custom hash option (`docs/research/better-auth.md` section 5).

Pick: argon2id with `@node-rs/argon2` (ADR-0012).

## 6. Queue and scheduler

Question: which job queue and which scheduler, without Postgres?

Candidates: BullMQ, NATS JetStream, plain Redis Streams; Go asynq and Watermill (`docs/research/queue-scheduler.md`).

Evidence (`docs/research/queue-scheduler.md` section 5):
- Throughput: NATS JetStream was fastest (2,188 jobs/s TS, 2,570 Go). BullMQ had a median of 1,574 jobs/s, with runs from 805 to 1,696. The report says the load can handle the demo (the weather demo) by 1000x for every candidate.
- Worker killed mid-job: BullMQ, NATS, asynq and Watermill all retried with 0 lost. Plain Redis Streams lost the job unless we wrote the claim loop.
- Retry, dead letter, delay and dedup are built into BullMQ.
- Scheduler on 2 instances: BullMQ job schedulers ran exactly once per tick, 30 of 30, with no lock code. In-process crons ran 60 times without a lock.

Pick: BullMQ for queue and scheduler (ADR-0009). Reason: Redis is already in the stack (cache, Socket.IO, rate limit), so BullMQ adds no new server. Live push to browsers can also go through a BullMQ queue (not built, one api process needs none): 500 of 500 events arrived, 0 duplicates, p99 8 ms (`docs/research/two-services.md` section 2; ADR-0032).

Rejected: NATS JetStream was faster and had tight spreads, but it is a second server to run. Plain Redis Streams needs hand-written claim and delay code.

## 7. Realtime and Redis client

### Socket.IO adapter

Question: how do two api instances share Socket.IO rooms?

Evidence (`docs/research/websocket.md`):
- All adapters (classic, sharded, streams) lost 0 of 60,000 messages at 1,000 clients; p50 was 2.3 to 4.9 ms.
- The Socket.IO docs: "For new developments, we recommend using the sharded adapter, which takes advantage of the sharded Pub/Sub feature introduced in Redis 7.0." (https://socket.io/docs/v4/redis-adapter/).
- Only the streams adapter recovered the room and the missed message after a graceful server restart.

Pick: Socket.IO with the sharded Redis adapter (ADR-0010) when a second api process exists. Built for one process, without an adapter.

Trade-off: we followed the docs' recommendation, not the one measured advantage. If missed messages across restarts matter for your app, the streams adapter is the measured better choice.

### Redis client

Question: ioredis or node-redis (`redis`)?

Evidence:
- BullMQ 6.9.0 ships with ioredis 6.2.0, so one client serves queue, cache and Socket.IO (`docs/research/queue-scheduler.md` section 1).
- The Socket.IO docs warn that the `redis` package has "problems restoring the Redis subscriptions after reconnection" (`docs/research/websocket.md` section 6).
- Both clients kept the app serving while Redis was down, failed fast with the offline queue off, and used the cache again after Redis came back, with no process restart. A swap touches one function in `common.ts` of the spike (`docs/research/resilience.md` 3.5 and 3.7).

Pick: ioredis (ADR-0011).

Cost: ioredis has fewer contributors in 12 months (196 commits, 71 authors) than node-redis (488 commits, 100 authors), and 117 open issues against 70 (`docs/research/repo-health.md`).

## 8. Outbound HTTP client and resilience

Question: which client calls external APIs (the examples call a public holiday API), with timeout, retry and a circuit breaker?

Candidates: fetch + cockatiel, ky + cockatiel, axios + axios-retry, `@nestjs/axios`, `@nestjs/http-client` (`docs/research/resilience.md`, `docs/research/http-client.md`).

Evidence:
- fetch, ky, axios and `@nestjs/axios` passed 26/26 resilience checks (latency, connection reset, 5xx, 4xx, bad JSON, stale cache, breaker, Redis down). `@nestjs/http-client` passed 25/26; the one fail was a 100-connection stampede run through Docker on macOS that passed 12 of 12 on rerun. The cause is not proven (`docs/research/http-client.md`, @nestjs/http-client section).
- `@nestjs/http-client` defaults, read from its source: 3 attempts, retries on 408, 429 and 5xx, safe methods only, `Retry-After` honored, full jitter. It needed only 2 non-default settings (`timeout`, `retry.attempts`) plus a breaker. axios needed 4 settings plus a retry plugin.
- Install size: 308 KB, no runtime dependencies, 0 advisories.
- axios: 83 advisories (75 in 2026); a malware release on 2026-03-31 (GHSA-fw8c-xr5c-95f9, https://github.com/advisories/GHSA-fw8c-xr5c-95f9); GHSA-5gxj-9r28-x6r4 has no patched version. axios-retry is archived and deprecated on npm (`docs/research/http-client.md` section 6 and 3.5).
- No breaker library is built into any client; cockatiel plugs into `@nestjs/http-client` as an interceptor that runs once per attempt.
- Cache stampede: with single-flight on, 100 concurrent cold misses made 1 upstream call in 27 of 27 runs; with it off, 37 to 101 calls, and the breaker sometimes opened and returned 502 (`docs/research/resilience.md` 3.6).

Pick: `@nestjs/http-client` 1.0.0 with a cockatiel breaker as an interceptor, explicit `timeout` and `retry.attempts`, and a single-flight cache (ADR-0017). Owner reason: it is the official NestJS client. Built on 2026-12-24 without the breaker, with the cache in memory: one api process and one low-traffic call do not need more.

Risk: the package is about 3 months old (1.0.0 on 2026-12-04), has 11 stars, and most human commits come from one person, the Nest maintainer. Zero advisories on a new package is weak evidence.

## 9. Webhooks and the outbox

Question: how do we sign, send and receive webhooks without losing or doubling events?

Candidates: the official `standardwebhooks` libraries, hand-written HMAC, Svix (docs only) (`docs/research/security.md`).

Evidence:
- Signing: all 4 signers (TS and Go, official and hand-written) gave identical bytes; 16 of 16 cross-language pairs verified (`docs/research/security.md` section 5; spec at https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md).
- Sending: Svix's guide says "Write the event to a queue or an outbox table in the same transaction as the state change." (https://www.svix.com/resources/guides/webhook-reliability/). On SQLite, a rollback left 0 business and 0 outbox rows, and a row committed before a crash was delivered by a fresh worker (`docs/research/security.md` section 5).
- On MongoDB with Prisma 6.19.3 (`docs/research/outbox-mongo.md`): crash inside the transaction left nothing, 10 of 10; crash after commit delivered once, 5 of 5; crash after send kept 1 side effect at the receiver, 5 of 5.
- Two workers, 200 events: naive polling sent 143 to 190 duplicates per run on MongoDB; an atomic claim with a lease (Prisma `updateMany` on status and `lockedUntil`) gave 0 duplicates in 30 of 30 runs (`docs/research/outbox-mongo.md` 3.3).
- A standalone `mongod` failed every Prisma write with P2031, so MongoDB services need a replica set; the receiver must retry on P2034.

Pick: `standardwebhooks` for sign and verify, a transactional outbox in the events service (MongoDB), the relay in the worker entry, and receiver dedup on `webhook-id` (ADR-0018, ADR-0033). On 2026-12-20 tasks moved to api on SQLite (owner pick C2, option B), so the outbox is proposed to move to api with deliveries kept in events (ADR-0042, proposed).

Cost: the library has no multi-secret rotation; that is 3 to 5 lines of our code.

## 10. Security hardening

### SSRF on customer webhook URLs (ADR-0035)

Evidence (`docs/research/sec-hardening.md` section 2):
- The one maintained library found, `request-filtering-agent`, is an `http.Agent` and does not work with undici or `fetch`; it also has 3 advisories.
- Hand-written controls (about 70 lines: `node:net` BlockList, DNS lookup, and an IP check inside undici's connector) blocked all 16 attack URLs, including decimal, octal and hex forms of 127.0.0.1.
- A check before the request alone is not enough: in a simulated DNS rebinding, the naive version reached the internal canary once; the connect-time check blocked it. OWASP: "A second, unchecked DNS lookup between validation and connection can bypass these checks" (https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.md).
- Positive controls mattered: a first version blocked all IPv4 addresses by mistake, and only the positive test showed it.

### Rate limit across instances (ADR-0036)

Evidence (`docs/research/sec-hardening.md` section 3):
- With Redis storage, 30 requests alternating between 2 instances gave exactly 10 x 200 and 20 x 429. With the default in-memory storage, 20 x 200: the limit doubles with each instance.
- Fastify `trustProxy: true` let a spoofed `X-Forwarded-For` bypass the limit (30 x 200). Setting the proxy's address worked. A number is unsafe: the Nest docs say it "makes Fastify trust no proxy at all".

Pick: `@nestjs/throttler` with `@nest-lab/throttler-storage-redis`. Built on 2026-12-24 with the in-memory storage, for one api process. Two or more need the Redis storage.

Risk: that storage package peers only up to Nest 11, so it needs an npm `overrides` entry. Its Nest 12 issue (#75) has no maintainer reply (https://github.com/jmcdo29/nest-lab/issues/75).

## 11. Frontend router and UI

Question: React Router (framework mode, SPA) or TanStack Router, both with file-based routes?

Evidence (`docs/research/router.md` section 5):
- Type safety: TanStack Router failed `tsc` on all 5 wrong search-value, search-name and missing-route cases. React Router let 4 of 6 through, including `<Link to="/nope">`.
- Docs: TanStack calls file-based routing "the preferred and recommended way" (https://raw.githubusercontent.com/TanStack/router/main/docs/router/routing/file-based-routing.md). React Router's default is config in `app/routes.ts`; file routes are an add-on package.
- Auth guard: TanStack's `beforeLoad` made 0 unauthenticated API calls before the redirect; React Router's first `clientLoader` guard made 2, and needed `clientMiddleware` to reach 0.
- Bundle: total JS 140.4 against 162.8 kB gzip in TanStack's favor; React Router had the smaller largest chunk (67.7 against 123.0 kB).
- Repo health: no clear winner. TanStack/router has 375 open issues against 82, and a lower PR closure ratio (0.78 against 0.91), but faster first issue response (9.8 against 44.5 h).

Pick: TanStack Router with file-based routes, plus TanStack Query (ADR-0022). The owner already uses TanStack Query.

UI: a React SPA with shadcn/ui and Tailwind on Vite (ADR-0023). Weak evidence: this was the owner's existing choice. The only test is that `shadcn init` and a production build worked on both router spikes (`docs/research/tooling.md` 3.2). Vite was used in every spike but is recorded as assumed, not picked.

## 12. Monorepo tooling

Question: which task runner for a pnpm workspace? Candidates: Turborepo, Nx, moon, Vite+ (`vp run`).

Evidence:
- Cached rerun with nothing changed: Turborepo 0.94 s, moon 1.48 s, Nx 2.37 s. Cold build and test: no difference (`docs/research/tooling.md` section 5).
- Docker: `turbo prune --docker` rebuilt the api image after a web-only change in 6.8 s, against 14.4 s (moon) and 62.6 s (Nx). Turborepo's docs: "It only includes workspaces which api depends on" (https://turborepo.dev/docs/guides/tools/docker).
- Vite+: on an unchanged second run it re-ran 3 to 4 of 17 tasks, and it has no `--affected` and no Docker prune. Its licence was BUSL-1.1 on `main` from 2025-10-27 to 2026-02-27, MIT since (`docs/research/vite-plus.md` sections 3 and 4).

Pick: pnpm workspaces and Turborepo (ADR-0019). The owner already uses them.

## 13. Lint, format and test

Evidence:
- Vitest against Jest on the same 20 tests: 2.19 s against 3.21 s on SQLite, watch start 1.4 s against 3.6 s, no flags. Jest's ESM support needs `--experimental-vm-modules` (`docs/research/tooling.md` section 5; https://jestjs.io/docs/ecmascript-modules).
- NestJS DI works under Vitest 5 with no SWC plugin (`docs/research/vite-plus.md` section 4).
- Oxlint against ESLint: the same 7 findings; 6 of 6 seeded React, a11y and cycle bugs; cold lint 2.5 s against 4.5 s over 18 tasks; about 165 MiB against about 1.1 GB of memory (`docs/research/oxlint-turbo.md` section 4).
- Oxlint's `consistent-type-imports` autofix broke NestJS DI (the DI test failed 2 of 2), so it is turned off. With the 32-rule config, `--fix` changed 0 files.
- Oxfmt is beta and differed from Prettier on 10 of 211 files.

Pick: Vitest (ADR-0020); Oxlint, type-aware through `oxlint-tsgolint`, with `consistent-type-imports` off; Prettier until Oxfmt is stable (ADR-0021).

Weak point: `oxlint-tsgolint` has weaker repo health (median issue reply 98 h, absence factor 1) than oxc itself (3 h).

## 14. Structure and agent files

Question: feature-first or layer-first folders, and how to write agent instructions?

Evidence:
- No official source prescribes feature-first or layer-first. NestJS says "Modules are the recommended way to organize your components."; Turborepo fixes only `apps/` and `packages/` (`docs/research/structure.md` section 6).
- Agent trial: 3 skeletons, 6 runs each, 18/18 success, 0 wrong-place edits, 0 rule violations; mean tokens differ by under 4% (`docs/research/trials.md` section 5). The trial notes its task set was too easy to rank the skeletons.
- Claude Code reads `AGENTS.md` only when no `CLAUDE.md` exists, and a repo cannot change that setting. A `CLAUDE.md` that imports `@AGENTS.md` loads both (https://code.claude.com/docs/en/memory; `docs/research/structure.md` 3.4). agents.md: "The closest AGENTS.md to the edited file wins" (https://agents.md/).

Pick: folders follow NestJS feature modules (ADR-0004, ADR-0028); `AGENTS.md` with a `CLAUDE.md` that imports it, in the root and in each package (ADR-0038).

## 15. Service split

Question: how many deployable services, and which database each?

Evidence (`docs/research/two-services.md`):
- A pnpm + Turborepo skeleton with api (SQLite, Prisma 7) and events (then named alerts; MongoDB, Prisma 6) passed 16 of 16 build, test and typecheck tasks; each app loaded its own Prisma client with no copy step.
- The outbox in events and the relay in the worker entry delivered with verified signatures and 0 duplicates in a 2-worker run.

Pick: api on SQLite, events on MongoDB, and the worker as a second entry point of the events app (ADR-0025, ADR-0026). Owner reason: extra containers are fine. This split also makes the boilerplate show both databases. On 2026-12-20 the roles were redrawn for the tasks examples: api holds tasks and the event outbox, events holds webhook endpoints and deliveries (ADR-0041, proposed, supersedes ADR-0025).

## Limits of this review

- One machine, under load. All timings come from one Apple M3 laptop with other agents and apps running, at load averages from about 4 to over 100. Most reports ask for a rerun on a quiet machine before any ratio is quoted. We did not do that.
- Small runs. Many results rest on 3 to 5 runs, some on one run (Redis outage timings, the agent trial has 2 runs per cell).
- Spikes used an earlier demo. Most spikes ran on an earlier demo case (earthquake alerts, "Quake Watch"), so the reports mention quakes and USGS. The capabilities tested are the same. A later demo (Bangkok weather) was also removed on 2026-12-20. Neither changes what the spikes measured.
- Postgres numbers. The framework and first data-layer benchmarks included Postgres, which was later dropped. Those rows do not describe SQLite or MongoDB.
- Owner reasons. Several final picks rest partly on what the team already uses (pnpm, Turborepo, Vitest, TanStack Query, shadcn/ui) or on a preference (Prisma's company backing, the official Nest HTTP client). The data did not force those picks; it showed no blocker.
- CI runs on GitHub since PR #1 (ADR-0037 is still proposed). The TOTP replay hook depends on Better Auth internals.
- Young dependencies. `@nestjs/http-client` (3 months old) and the Prisma 7/6 split (pending Prisma 8) are expected to change.
- Excluded measurement. One latency comparison between two HTTP clients was taken while Redis was down and is not valid; it is not used here.
- Single source for one figure. `docs/research/decisions.md` and ADR-0007 give MikroORM's top author share as 73% of commits in 12 months; no report in `docs/research/` records it.
