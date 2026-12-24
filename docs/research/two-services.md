# Two services: pnpm + Turborepo skeleton and tests of ADR-0027, 0029 to 0033

Written 2026-12-20. Evidence only. Spike: `spikes/two-services/` (README has the rerun commands). Raw numbers: `results/two-services.json`, per-test files in `spikes/two-services/results/`. CI is out of scope (owner).

## 1. Versions and setup

Node v24.20.0, pnpm 11.25.0, Turborepo 2.11.17, Vitest 5.1.2, TypeScript 5.9.3, Nest 12.7.3 (Fastify 5.12.10), Prisma 7.10.1 (api, SQLite, `@prisma/adapter-better-sqlite3`), Prisma 6.19.3 (alerts, Mongo), Better Auth 1.7.31 (`mcp()`, `api-key`, `jwt`, `bearer`), `@modelcontextprotocol/server` and `client` 2.6.0, BullMQ 6.9.0, Socket.IO 4.8.4 with `@socket.io/redis-adapter` 8.3.0 (sharded), ioredis 6.2.0, jose 6.3.1, `standardwebhooks` 1.4.2. Docker: `redis:7-alpine` (`ts-redis`, 57601), `mongo:8` single-node replica set `rs0` (`ts-mongo`, 57602). Mac M3, load average 3.4 to 6.3 during runs (another agent ran in parallel), so timings are indicative.

Skeleton (section 7 of DESIGN.md): `apps/api`, `apps/alerts` (`src/main.ts` internal HTTP + `src/worker.ts`), `apps/mcp`, `apps/web` (Vite, imports `@rnb/contracts`, builds to 87 kB), `packages/contracts` (zod, no Nest). Differences from DESIGN.md: the package is named `contracts` (as the task said), not `schemas`; Better Auth uses its default password hash (not argon2id) to avoid one native build; `apps/web` is one file. A `tests` workspace holds the multi-process scripts.

## 2. Results

| ADR | Test | Result |
|---|---|---|
| 0029 | install, generate both clients, `turbo run build test typecheck --force` | pass: 16 of 16 tasks, 7 api tests |
| 0029 | `pnpm why @prisma/client` per app | pass: api 7.10.1 only, alerts 6.19.3 only ("Found 1 version") |
| 0029 | `pnpm deploy --prod` | needs `--legacy` (error below); then pass |
| 0029 | deployed dir loads its own client, one query, no copy step | pass: api 7.10.1 on SQLite, alerts 6.19.3 on Mongo (`$transaction`), also with `src/` removed |
| 0029 | `turbo prune` + `pnpm install --frozen-lockfile` + build + same query | pass for both apps |
| 0027 | Vitest `overrideProvider` swaps an in-memory fake, Prisma replaced by `{}` | pass |
| 0027 | class missing an interface method fails `tsc` | pass: TS2420, exit 2 (control class: exit 0) |
| 0030 | 43 routes read from the live Fastify router, anonymous call | pass: 0 accidentally public, 8 private `/v1` routes all 401 |
| 0030 | public routes pay no session lookup | pass: 0 `getSession` calls on all 32 public and Better Auth routes |
| 0030 | `/internal/*` no token, wrong token, session cookie only, correct token | 401, 401, 401, 200 |
| 0031 | mcp in its own process accepts api's MCP OAuth token (JWKS), serves own PRM | pass |
| 0031 | API key checked from mcp through api `/internal/api-keys/verify` | pass (valid, x-api-key, wrong 401, revoked 401) |
| 0031 | internal hop latency, 200 sequential tool calls | mcp to api p50 2.09 ms, p99 6.22 ms (n=400); whole tool call p50 7.48 ms |
| 0032 | 500 events, both api instances consume, client on B | pass: 500 received, 0 lost, 0 duplicate; p50 2 ms, p99 8 ms |
| 0032 | same, only A consumes (every event crosses to B) | pass: 500, 0, 0; p50 2 ms, p99 5 ms |
| 0033, 0025 | outbox row written in the event transaction, relay in worker entry, `standardwebhooks` receiver | pass: 1 delivery, signature verified, row `delivered`, 1 attempt |

### 2.1 ADR-0029 one Prisma major per package

- `pnpm install` first stopped with `[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: @prisma/client@6.19.3, @prisma/engines@6.19.3, @prisma/engines@7.10.1, better-sqlite3@12.11.1, better-sqlite3@13.2.0, esbuild@0.28.2, msgpackr-extract@3.0.7, prisma@6.19.3, prisma@7.10.1`. Fix: an `allowBuilds` map in `pnpm-workspace.yaml` (key names above set to `true`). This is a new setup step that the ADR does not mention.
- `turbo.json`: `generate` task with `outputs: ["src/generated/**"]`; `build`, `test`, `typecheck` depend on `^build` and `generate`. `prisma generate` printed `Generated Prisma Client (7.10.1)` for api and `(6.19.3)` for alerts. Prisma 6 generate needed no `DATABASE_URL`.
- No root `node_modules/@prisma`; each app has its own symlink to its own `@prisma/client` (checked with `ls -la`). Generated clients import `@prisma/client/runtime/client` (api) and `@prisma/client/runtime/library` (alerts); each resolves in its own app.
- `pnpm --filter @rnb/api deploy --prod <dir>` exact error: `[ERR_PNPM_DEPLOY_NONINJECTED_WORKSPACE] By default, starting from pnpm v10, we only deploy from workspaces that have "inject-workspace-packages=true" set ... run "pnpm deploy" with the "--legacy" flag or set "force-legacy-deploy" to true`. Minimal fix: `--legacy`. I did not try `inject-workspace-packages=true`.
- The deploy dirs were outside the repo (`$TMPDIR/ts-deploy-api`, `ts-deploy-alerts`), with no ancestor `node_modules`, so a stray parent install could not give a false pass. Smoke output (cwd = deploy dir): `{"app":"alerts","clientVersion":"6.19.3",...}` and `{"app":"api","clientVersion":"7.10.1",...}`; each `@prisma/client` resolved to the deploy dir's own `.pnpm` folder. The api smoke wrote and read a SQLite row; the alerts smoke wrote a Mongo document inside `$transaction` and deleted it.
- The old copy step has two parts. (a) Copying `@prisma/client@6` beside the generated client: not needed. (b) The Prisma 6 engine file `libquery_engine-darwin-arm64.dylib.node`: tsc does not copy it to `dist/`, yet the deployed alerts app still queried Mongo with `src/` removed. `find` showed the engine in `node_modules/.pnpm/@prisma+engines@6.19.3/...`, which pnpm installed because `prisma` is a peer of `@prisma/client`. So no copy step on macOS arm64. Not tested: a Linux image (needs `binaryTargets` in the generator for musl or debian); a Docker build.
- Side effect found: after `pnpm deploy --legacy --prod`, the next `pnpm` command in the workspace failed: `[ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY] Aborted removal of modules directory due to no TTY` (it tried `pnpm install --prod`). `pnpm install` repairs it. The deploy script ends with `pnpm install`. In CI, set `CI=true` or deploy from a separate checkout.
- `pnpm deploy --legacy` copied the gitignored `src/generated/` into the deploy dir. A Docker image from `turbo prune` runs `generate` in the build stage instead.
- `pnpm exec prisma ...` also hit the abort above; I called `node_modules/.bin/prisma` directly.

### 2.2 ADR-0027 repository pattern

Module `places` in api: `places.repository.ts` (interface + `Symbol`), `places.prisma-repository.ts`, service with `@Inject(PLACES_REPOSITORY)`, module binds with `useClass`. Alerts has the same for `outbox` and `events`. Test `places.service.test.ts`: `Test.createTestingModule({ imports: [PlacesModule] }).overrideProvider(PLACES_REPOSITORY).useValue(fake).overrideProvider(PrismaService).useValue({})`; list by owner returns only that owner's rows, zod rejects a bad place. Explicit `@Inject` worked under Vitest 5 with no SWC plugin. Compile check, exact output:

```
test/negative/bad-missing-method.ts(2,14): error TS2420: Class 'Bad' incorrectly implements interface 'PlacesRepository'.
  Property 'create' is missing in type 'Bad' but required in type 'PlacesRepository'.
exit=2
```

The fixture sits in `test/negative/` with its own tsconfig, excluded from `typecheck`; a Vitest test runs `tsc -p` on it and a good class (exit 0).

### 2.3 ADR-0030 default-deny guard

`SessionGuard` (global `APP_GUARD`): path starts with `/internal` means shared token only; else `@Public()` metadata passes with no lookup; else `auth.api.getSession` or 401. Routes were collected with a Fastify `onRoute` hook, not a hand list: 43 method-route pairs. Anonymous result: `/v1/public/*` 200 (2), `/v1/*` private 401 (8: `me`, `rules` x2, `settings`, `settings/theme`, `rules/1`, `places` x2), `/internal/*` 401 (3), `/api/auth/*` and the Better Auth metadata route answer for themselves (200/400/405). 0 routes outside the intended public list returned non-401. `getSession` counter: 1 per private call, 0 on all public routes. `/internal/ping` with `?x=1` and `/../` gave 401; `//internal/ping` and `/INTERNAL/ping` gave 404 (Fastify routing is case sensitive and does not merge slashes), so none reached a handler.

Finding: Nest `@All()` registers 15 HTTP methods per route (TRACE, QUERY, SEARCH, WebDAV verbs). `new Request(..., { method: "TRACE" })` threw `TypeError: 'TRACE' HTTP method is unsupported` (a 500) until I returned 405. `@thallesp/nestjs-better-auth` was not used; this is the cost of the in-house forwarder.

### 2.4 ADR-0031 api as the only gateway

mcp runs from `ts-deploy-mcp` as its own process. It verifies the JWT with `createRemoteJWKSet(api/api/auth/jwks)`, `issuer` = api issuer, `audience` = mcp's own `/mcp` URL (api configured with `mcp({ resource: "http://localhost:57613/mcp" })`). API keys go to `POST /internal/api-keys/verify` with `x-internal-token`. All 10 checks passed:

- `POST /mcp` with no token: 401, `WWW-Authenticate: Bearer resource_metadata="http://localhost:57613/.well-known/oauth-protected-resource/mcp"` (from mcp).
- mcp PRM: `resource` = mcp `/mcp`, `authorization_servers` = `["http://localhost:57611/api/auth"]`.
- api serves AS metadata at `/.well-known/oauth-authorization-server/api/auth` (S256, `jwks_uri`, `registration_endpoint`).
- Official SDK client against the mcp origin: 401, discovery through mcp PRM, api AS metadata, DCR, authorize with `resource=http://localhost:57613/mcp`, consent, token, `callTool` returned `Silom: 33C, humid`. Token `aud` = `[mcp /mcp, api userinfo]`. Same pin `2026-07-28` as better-auth.md 3.9.
- Tampered JWT, random bearer, session cookie only: 401 from mcp. A different resource at authorize: `error=invalid_target ... requested resource http://evil.test/mcp is not configured`.
- API key: tool call worked with `Authorization: Bearer zs_...`; `x-api-key` passed auth; wrong key 401; revoked key 401; verify route without the token 401.
- Latency (200 sequential tool calls after 20 warm-up, same machine, load average 6.3 at start): whole tool call p50 7.48 ms, p99 13.28 ms. mcp to api internal HTTP, measured inside mcp with `fetch` (400 hops: one key verify plus one forecast per call, pooled): p50 2.09 ms, p99 6.22 ms. JWT verify against cached JWKS: p50 0.20 ms, p99 0.37 ms (n=201); `tools/list` through a JWT p50 2.27 ms. For comparison better-auth.md 3.11 measured 42 ms p50 for `getSession` at 16 connections; this test is 1 connection, so it is not like for like.
- Finding: the `api-key` plugin's built-in per-key rate limit applies to every `verifyApiKey` call from mcp. My first latency run failed with `Error POSTing to endpoint: {"error":"invalid_token"}` while calling one key in a loop (the plugin default allows 10 per window); setting `apiKey({ rateLimit: { enabled: false } })` fixed it (confirms better-auth.md 3.9 "10 passed, then 401"). The server log shows the two expected `Failed to validate API key` errors.

### 2.5 ADR-0032 live push

Path: test adds `evaluate-rules` jobs; alerts worker (Prisma 6, Mongo) writes `AlertEvent` (and outbox rows) in one transaction, then adds a `live-push` job (job id `<run>-<seq>`); api consumers (BullMQ `Worker`, concurrency 8, `maxRetriesPerRequest: null`) emit `io.to("user:<id>")`; sharded adapter, `subscriptionMode: "dynamic"`. Client: `socket.io-client` on api B with a bearer token (handshake checks the session; a bad token got `unauthorized`). 500 events, 5 ms apart, one run per mode:

| Mode | Received | Lost | Duplicate | Consumed by A / B | Worker enqueue to client p50 / p99 / max | `evaluate-rules` enqueue to client p50 / p99 |
|---|---|---|---|---|---|---|
| both consume | 500 | 0 | 0 | 249 / 251 | 2 / 8 / 15 ms | 7 / 19 ms |
| only A consumes (all cross) | 500 | 0 | 0 | 500 / 0 | 2 / 5 / 10 ms | 6 / 18 ms |

Mongo held 500 `AlertEvent` rows in the first run. Both apis shared one SQLite file (reads only, for session lookup); concurrent writers were not tested. Clocks are one machine. Finding: BullMQ rejects `:` in a custom job id (`Custom Id cannot contain :`, `job.js` line 919); my first ids were `<run>:<seq>`. The worker failed after the Mongo transaction had committed, so the event row existed and the push was lost: with enqueue after commit, a retry writes the event twice. Use an idempotent event id or write the live-push job inside the retry-safe step.

### 2.6 ADR-0033 and 0025 outbox in alerts

`events.prisma-repository.ts`: one `$transaction` creates `AlertEvent` and one `Outbox` row per endpoint (retry on `P2034`, up to 8). `relay-outbox.processor.ts`: the claim from outbox-mongo.md 3.4 (`findFirst` + `updateMany` on `status` and `lockedUntil`), `standardwebhooks` `Webhook.sign`, `fetch` with `redirect: "manual"`, mark `delivered` on 2xx. `worker.ts` loops `tick()` with a 50 ms poll beside the `evaluate-rules` consumer. Result: alerts HTTP `POST /internal/endpoints` 401 without the token, 201 with it; one event gave 1 delivery, `Webhook.verify` on the raw body OK, outbox `delivered`, `attempts` 1, 594 ms from enqueue to delivery (poll 50 ms; includes the job and the Mongo transaction). The receiver rejected a tampered body (401) and a wrong secret (401). Extra: second worker process, 60 events: 60 delivered, 60 sends, 0 duplicates (one run only; outbox-mongo.md has 30 runs).

## 3. Not tested

- Docker images and a Linux build of Prisma 6 (engine `binaryTargets`); Windows.
- `pnpm deploy` with `inject-workspace-packages=true`; pnpm versions other than 11.25.0.
- Concurrent writers on one SQLite file; Redis failover; the `live-push` consumer when api is down (retry path); the SPA over a real browser.
- A refresh token flow, token expiry, or the sign-out case through the split mcp (better-auth.md 3.9 already says a JWT outlives sign-out).
- Order of events in `live-push` (BullMQ is not strictly ordered with concurrency 8).
- Throughput under load; one run per cell for 0032 and 0033, so no spread is given.

## 4. Data favors

- ADR-0029: data favors one major per package because both deployed apps loaded their own client and queried (7.10.1 SQLite, 6.19.3 Mongo) with no `@prisma/client` copy; two setup steps the ADR lacks are `allowBuilds` and `--legacy` plus a `pnpm install` after deploy.
- ADR-0027: data favors the pattern because the fake replaced Prisma in the test and a missing method failed tsc with TS2420.
- ADR-0030: data favors the in-house guard because 0 of 43 routes were public by accident and public routes made 0 session lookups.
- ADR-0031: data favors the split because mcp verified api-issued tokens and keys from another process at 2.09 ms p50 per internal call; the per-key rate limit must be turned off or raised.
- ADR-0032: data favors the queue because 500 of 500 arrived, 0 duplicates, p99 8 ms, also when every event crossed instances.
- ADR-0033 and 0025: data favors the placement because the happy path and a 2-worker run delivered with verified signatures and 0 duplicates.
