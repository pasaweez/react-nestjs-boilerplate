# Core architecture (K1-K7)

Status: proposed. It waits for the owner's review. No app code exists yet.

Goal: build the core of the boilerplate (SPEC.md K1-K7). The core must work with no examples. Examples must plug in at a few fixed places. One command must remove them.

Full sketch: `spikes/core-arch/candidate-2/` (base) and `spikes/core-arch/candidate-1/` (graft source). Prototype reports: `spikes/core-p1/` to `spikes/core-p4/` (`RESULTS.md` in each). The sketch typecheck needs `pnpm install` in a prototype app first; its `tsconfig` points at that `node_modules`.

Labels: **observed** means a prototype ran it. **inferred** means nothing ran it.

## 1. What the prototypes found

| Question | Result | Evidence |
|---|---|---|
| Can `user.created` commit with the user row? (no longer needed, see section 4) | Yes, with a SQLite `AFTER INSERT` trigger on `user`. 200 of 200 sign-ups, 2.8 s. A Better Auth `before` hook with `transaction: true` also works, but 155 of 200 sign-ups failed at default options. An `after` hook is never atomic. | core-p1 Q1 (observed) |
| Is the trigger safe in migrations? (no longer needed) | Not by itself. A migration that rebuilds `user` drops the trigger with no warning. A rebuild of `OutboxEvent` fails halfway. Fix: drop the trigger first and create it last. A check script enforces this. | core-p1 Q1d (observed) |
| Does the Prisma 7 multi-file schema work with `examples/`? | Yes. But a relation from an example model to `User` needs a field on core `User`. So example models use a plain `ownerId` column, with no relation and no foreign key. | core-p1 Q2 (observed) |
| Is SQLite through Prisma 7 safe? | **No.** On `@prisma/adapter-better-sqlite3` 7.10.1, a write that returned OK joins another caller's open transaction and is lost when it rolls back. 500 writes during an interactive rollback: 0 kept. During a batch `$transaction([...])` rollback: 0 kept. During a failing nested write: 471 kept. This is Prisma issue [#30623](https://github.com/prisma/prisma/issues/30623), open. The fix, PR [#30701](https://github.com/prisma/prisma/pull/30701), is merged to the v7 branch but not released (npm latest is 7.10.1). | core-p2 Q1 (observed; the interactive case was rerun by the main session) |
| What fixes it? | Our own guard on the adapter, four parts: one lock for all queries, a write lock at the start of each transaction, `ROLLBACK` when `COMMIT` fails, and an error when code uses the outer client inside a transaction. Each part was tested alone in P2. P4 ran all four together under Better Auth (next row). | core-p2 Q1, Q2 (observed) |
| Does Better Auth work on the guard? | Yes. 3 runs of 200 sign-ups, 50 rolled-back transactions and 200 plain writes at once: 200 of 200 sign-ups have user, account and event rows; 200 of 200 writes kept; 0 hangs; 0 false errors. Sign-in and `getSession` work. With the lock off, 67 to 73 sign-ups were lost, so the test does hit the bug. One rule found: `db.client.$transaction` must be `undefined`, not a function that throws. | core-p4 Q1 (observed) |
| Why not `@prisma/adapter-libsql`? | It is isolated too (0 lost), but it was 1.4 to 1.8 times slower on 2,000 inserts, it reset `busy_timeout` to 0 after one transaction unless set in config, and read-then-write transactions still failed without a write lock first. The guard keeps the adapter ADR-0008 picked at the same speed. libsql stays the fallback. | core-p2 Q1, Q2b (observed) |
| How does an MCP client get a client id with DCR off? | A seed script calls `auth.api.adminCreateOAuthClient` on the server. Then code + PKCE gives a token, and `/oauth2/register` returns 403. **Security finding:** with DCR off, a normal signed-in user could still create a client (201) through `/oauth2/create-client`. Fix: `clientPrivileges: () => false` in the api (then 401), allowed only in the seed script. | core-p4 Q2 (observed) |
| Does the outbox claim work with 2 processes? | Yes. 200 of 200 rows claimed once, 5 runs. `lockedUntil` must be NOT NULL. Times must be bound from JS, not SQL `datetime()`. | core-p2 Q2 (observed) |
| Does the BullMQ job id stop a repeat? | Only while the job still exists. After the job is removed, a repeat runs again. The events unique key `(eventKey, endpointId)` is the real guard. | core-p2 Q2c (observed) |
| Can code-first OpenAPI have `webhooks`? | Yes. `@nestjs/swagger` 12.1.3 reads `webhooks` from the document config. Spectral is clean, ajv validates real payloads, Scalar shows them. | core-p3 Q1 (observed) |
| Does `@nestjs/bullmq` fit? | Not well. Redis down: `init()` hangs (3 of 3, 30 s), and `app.close()` waits on `worker.close()`. Two processors on one queue split jobs 50/50 by chance. The `JobDef` runner: 0 connections in the spec script, exit 0 in 3 of 3. Its `startJobs` waits while Redis is down, so it must run after `listen()` and must not block it. `ioredis` must be a direct dependency. | core-p5 (observed) |
| Can the inbound webhook read the raw body beside Better Auth? | Yes, with `rawBody: true` and the default body parser. `bodyParser: false` turns raw body off with no error. | core-p3 Q2 (observed) |

## 2. The design

The base is candidate 2, "explicit manifest, plain data". Nothing is found at runtime. Each list comes from one typed object in code.

### One event catalog

- `packages/schemas/src/events/core.ts` defines one core event: `webhook.test`. Core raises no event through the outbox (owner decision, section 4).
- Each event has `raisedBy` (app or events), a zod `data` schema, a `key`, and a `subject` (the owner user id). With no operator events, every event goes to the owner's endpoints, so no `audience` field.
- `catalog.ts` joins core events and example events in one line.
- These all come from the catalog: the type of `raise()`, the outbox key, the list of events a user can subscribe to, fan-out routing, payload checks, and the OpenAPI `webhooks` block.
- After `examples:remove`, the example events are gone from every one of these places.

### One way to write a row and an event

- `apps/api/src/db/db.ts` holds the SQLite guard from section 1. It gives `Db { client, transaction }`.
- `client` has no `$transaction`. So `db.transaction` is the only way to start one.
- A feature has a pure function that returns `{ next, events }`. Its `*.prisma-repository.ts` writes the row and calls `appendEvents(tx, events)` in the same transaction.
- `appendEvents` uses `INSERT ... ON CONFLICT DO NOTHING`. A repeated request writes no second event.

### Event path (SPEC 7.4, two changes)

1. The api relay claims outbox rows every 1 s and drains up to 500 rows a tick. It adds a `fan-out-event` job with job id = event id, then marks the row `handed_off`.
2. events writes one `Delivery` per matching endpoint, **one row at a time with no transaction**. The unique key skips repeats. (SPEC 7.4 step 4 now says this. The old SPEC way also works: a repeat fails the whole transaction, and the first run already wrote every row. One row at a time is simpler: no `P2034` retry loop, and a run that stops halfway is completed by the job retry. One difference: a repeat can add a delivery for an endpoint that was created between the two runs.)
3. The delivery relay claims one delivery with a 60 s lease and a claim token. It signs, sends, and writes the next state. The next state comes from a pure function. A 410 response disables the endpoint. The SSRF check runs at registration and before every send, and it pins the checked IP.
4. No core event goes through the outbox. The K3 outbox test uses a test-only event type. `task.completed` (E5) is the real producer while examples exist.

### Examples seam

- Each app has `src/manifest.ts` (the manifest type and an empty value) and `src/examples.ts` (the list of Nest modules, jobs, MCP tools, or nav links).
- Core reads only the manifest. Oxlint fails any other import of `examples/`.
- `pnpm examples:remove` deletes the example folders listed in SPEC 3.1 (not every folder named `examples`), the Prisma clients and `dist/`, rewrites each `src/examples.ts` to the empty value, then regenerates the specs and builds, which also rebuilds the route tree. Then it prints the migration step.

### Jobs

- No `@nestjs/bullmq`. A small `JobDef` table and a runner start the workers after boot.
- All timed jobs share one `api-schedules` queue. At boot, a scheduler with no job in the table is removed. So a removed example leaves no live scheduler in Redis. Worker concurrency is at least the number of timed jobs. (SPEC 7.3 updated, owner decision.)
- The events worker is plain code with two loops, not a Nest app. events HTTP stays Nest.
- Failed jobs are logged as `failed for good` on the last attempt. Alerting on them is the adopter's job (BullMQ going-to-production checklist).

### Spec generation

- `spec:generate` builds the api app with fake config and never connects to Redis or SQLite. Every connection is lazy.
- It writes `openapi.json` (with `webhooks` from the catalog) and `asyncapi.yaml` (from the socket event catalog).
- `spec:check` fails and prints the changed path when the committed file is old.

### Auth

- Global `SessionGuard`: default deny, `@Public()` opens a route. events checks the internal token on every route.
- Better Auth: argon2id, cookie cache off, 2FA with the TOTP replay guard, passkey, generic OIDC (mock in compose), `mcp()` with DCR off and refresh reuse 0, API keys with a raised per-key limit. Settings come from `spikes/sec-hardening`.
- Passkeys require user verification: passkey sign-in skips TOTP, and without it a passkey is one factor (NIST SP 800-63B-4 App. B). OIDC sign-in also skips TOTP: MFA is the IdP's job, the app does not check `acr`/`amr` and treats the sign-in as single-factor strength (OWASP ASVS 6.8.4 fallback).
- MCP `offline_access` is allowed. Access token 900 s. Refresh token 30 days (2,592,000 s), renewed on each refresh, and it survives sign-out (OIDC Back-Channel Logout 1.0, 2.7).
- Revoking a client (step 6b, ASVS 10.4.9): `@better-auth/oauth-provider` 1.7.31 has `GET /oauth2/get-consents` and `POST /oauth2/delete-consent`, but delete-consent removes only the consent row and the refresh grant does not read it, so the client keeps refreshing. `POST /oauth2/revoke` needs the token itself, which the user does not have, and `delete-client` is refused (`clientPrivileges`). So the api route `DELETE /v1/connected-apps/{id}` deletes the consent and the user's refresh tokens for that client in one transaction (built in step 6b). Access tokens already issued stay valid up to 900 s. An authorization code issued before revoke and not yet exchanged can still be exchanged until it expires (600 s); its row is JSON text in `verification`, so it is not deleted.
- mcp checks Origin and Host, then an API key through api `/internal/api-keys/verify`, or a JWT through api's JWKS.

### Folder tree (core only)

```
packages/schemas/src/
  events/define.ts, core.ts, catalog.ts, openapi-webhooks.ts
  socket-events.ts, jobs.ts, webhook-endpoints.ts, ids.ts
  manifest.ts, examples.ts, examples/
packages/nest-common/src/
  webhook-sender.ts (SSRF check, IP pinning, signing, send), http-exception.filter.ts, redis.ts
apps/api/
  prisma/schema/auth.prisma, core.prisma, examples/
  openapi.json, asyncapi.yaml (both generated and committed)
  src/main.ts, app.ts, spec.ts, config.ts, manifest.ts, examples.ts
  src/db/db.ts                 the SQLite guard
  src/auth/                    Better Auth, SessionGuard, @Public, TOTP replay guard
  src/outbox/                  decision.ts, outbox.repository.ts, outbox.prisma-repository.ts, outbox.jobs.ts
  src/jobs/jobs.ts             JobDef table and runner
  src/live/                    Socket.IO gateway, live-push consumer
  src/webhooks-in/             verify on raw body, record webhook id once
  src/webhook-endpoints/       /v1/webhook-endpoints, forwards to events
  src/internal/                /internal/api-keys/verify
  src/health/
  src/examples/
apps/events/
  prisma/schema.prisma         WebhookEndpoint, Delivery
  src/main.ts                  internal HTTP, token on every route
  src/worker.ts                worker entry
  src/endpoints/               module, service, repository, prisma-repository
  src/deliveries/              repository, prisma-repository, fan-out.ts, attempt.ts (pure)
  src/jobs/fan-out-event/, src/jobs/relay-deliveries/
apps/mcp/src/                  main.ts, auth.ts, tools.ts (whoami), manifest.ts, examples.ts
apps/web/src/                  routes/ (index, sign-in, settings/*), api/gen/, api/mutator.ts, manifest.ts, examples.ts
scripts/                       examples-remove.ts, check-migrations.ts, fixtures/probe-example/, test/cross/
```

### Key types

```ts
// packages/schemas/src/events/define.ts
type RaisedBy = 'app' | 'events';   // 'events' = webhook.test, written in events
type EventDef = {
  raisedBy: RaisedBy;
  summary: string;
  data: z.ZodType;                 // payload `data` schema
  key(data): string;               // event key = `<type>:<key(data)>`
  subject(data): string;           // owner user id; required unless raisedBy is 'events'
};

// apps/api/src/outbox/decision.ts
interface Decision<T> { next: T; events: EventDraft[] }   // returned by pure feature logic
raise<T extends AppEventType>(type: T, data: EventData<T>): EventDraft

// apps/api/src/db/db.ts
type Tx = /* Prisma tx client */ & { readonly __tx: true };   // branded
type DbClient = Omit<PrismaClient, '$transaction'>;          // $transaction is undefined at runtime
interface Db { client: DbClient; transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>; close(): Promise<void> }

// apps/api/src/outbox/outbox.prisma-repository.ts
appendEvents(tx: Tx, drafts: readonly EventDraft[]): Promise<{ appended: number; duplicates: number }>

// apps/api/src/manifest.ts
interface ApiExamples { modules: Type[]; jobs: JobDef[] }
const noExamples: ApiExamples = { modules: [], jobs: [] };
```

Full sketch files: `spikes/core-arch/candidate-2/sketch/`.

### Changes to accepted docs

- `asyncapi.yaml` is generated from the socket event catalog. DESIGN.md says hand-written. Generated means it shrinks after removal.
- The events worker loop is plain code, not a Nest app. events HTTP stays Nest.
- events keeps `src/jobs/<job>/` folders (AGENTS.md rule), grafted back from candidate 1.
- events and api keep the repository interface and `*.prisma-repository.ts` per module (ADR-0027). Candidate 2's sketch left them out of the tree; they exist.
- `src/auth/` passes the Prisma client to Better Auth. This is the one exception to "only `*.prisma-repository.ts` imports Prisma". AGENTS.md gets a line for it.
- Better Auth runs with `clientPrivileges: () => false` (P4 finding). Only the seed script creates OAuth clients.
- SPEC 7.3 per-job queues and SPEC 7.4 steps 4 and recipients: see section 4.

## 3. Synthesis decision

- Two runners drafted designs: candidate 1 on Sonnet ("Nest-native": `forFeature` and `DiscoveryService`) and candidate 2 on Opus ("explicit manifest").
- The cross-judge step was skipped. The arena rule needs a judge from another vendor, and every configured model is Claude.
- **Base: candidate 2.** Reasons:
  - It had more proof. Its catalog types compiled with and without examples (the main session reran this: exit 0). A control run failed as expected. Oxlint caught exactly the 2 planted bad imports.
  - Its lists live in files. The compiler sees them, and the removal script has a file to rewrite. Candidate 1 finds its lists with `DiscoveryService` at runtime. A missing registration then shows up only at the first `raise`.
  - Both candidates build the Nest app for spec generation without `init()`. P3 built the document before `listen()` and it worked, but P3 had no Redis or BullMQ. That part is not proven for either candidate (section 5).
- **Both agreed** on: the P2 guard, a branded transaction type, catalog-driven `webhooks`, and a K7 proof with a probe fixture that checks the specs grow before it removes anything.
- **Grafts from candidate 1:**
  - Name the one rule exception in `AGENTS.md`: `src/auth/` passes the Prisma client to Better Auth's adapter.
  - Put the cross-app tests (api + events + worker + mcp) in one harness, `scripts/test/cross/`, run by `pnpm test:repo`.
  - Add core tests SPEC does not list: guard cases from P2, outbox rollback, and a kill between job add and mark.
  - Keep the risk "user row without account row" (Better Auth `transaction: false`) on the open list.

## 4. Questions for the owner

1. **`user.created`.** Decided by the owner: removed from core. A new user has no endpoint, and an operator endpoint is out of scope. The outbox stays core with no core producer.
2. **Delivery insert.** Decided by the owner: one insert per delivery with no Mongo transaction; the unique key is the guard. SPEC 7.4 step 4 updated. Basis: Idempotent Consumer (microservices.io/patterns/communication-style/idempotent-consumer.html) and MongoDB "an operation on a single document is atomic" (mongodb.com/docs/manual/core/transactions). No source compares the two ways directly.
3. **One schedule queue.** Decided by the owner: one `api-schedules` queue; stale schedulers are removed at boot. Prior art: Solid Queue README (Recurring tasks) and sidekiq-cron README (Schedule vs Dynamic jobs). BullMQ docs say a scheduler with no worker keeps only one waiting job, so the gain is no leftover data, not a fix for a crash.
4. **No `@nestjs/bullmq`.** Picked by measurement while the owner was away (core-p5); the owner can still change it. With `@nestjs/bullmq` 12.0.2 and Redis down, a spec script that calls `init()` hung 3 of 3 runs (killed at 30 s), and `main.ts` never reached `listen`. Two `@Processor` classes on one `api-schedules` queue split all jobs about 50/50 whatever the job name, so the owner's one-queue decision needs a dispatcher anyway. It has no public API to list processors for the stale-scheduler cleanup. The `JobDef` runner opened 0 Redis connections in the spec script and the app listened before Redis was up.
5. **Prisma 7.11.** When 7.11 is released, drop only the lock part of the guard? My pick: yes, after the P2 tests pass on 7.11.

## 5. Not proven yet

- Two api processes with Better Auth writes on one SQLite file. P2 ran two processes without Better Auth; P4 ran Better Auth in one process.
- Passkey, API key and argon2id writes on the guarded client. P4 covered email sign-up, sign-in and sessions only.
- The mock OIDC image, the gitleaks image, and orval on a document with `webhooks`.
- A real MCP client (P4 used a scripted code + PKCE flow).
- CI (ADR-0037). There is no remote yet, so CI steps run locally.
- K7 has nothing real to remove until E1 lands. The probe fixture proves the seam now. The full K7 scenario runs again with E1.

## 6. Proposed build order

Each step is one local commit unit with at most 5 live check lanes.

1. `packages/schemas` catalog and type tests, plus `apps/api/src/db/db.ts` with the P2 tests in Vitest.
2. api auth (K1) on the guarded client.
3. API boundary (K2): `SessionGuard`, internal token, events skeleton.
4. Event path (K3): outbox relay, fan-out, delivery relay, SSRF, `webhook.test`.
5. mcp (K4): auth and `whoami`.
6. API docs (K5): `spec:generate`, `spec:check`, Scalar, AsyncAPI, orval, and the web core pages.
7. Run and ship (K6): compose with health checks, secret scan, CI file.
8. Example removal (K7): the script, the probe fixture test, and the Oxlint rule.
