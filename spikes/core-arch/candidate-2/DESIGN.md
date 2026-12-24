# Candidate 2: explicit manifest, plain data

Core architecture for K1-K7 (`docs/spec/SPEC.md` sections 4 and 8). Sketch files are in `sketch/`, laid out as repo paths. Labels: **observed** (a prototype or spike ran it), **source** (read in a doc or package), **inferred**, **untested**.

## Problem

The core must run with no business domain, yet give examples a seam they can plug into and be torn out of with one command (ADR-0040, SPEC 3.2). Three facts make the shape non-obvious:

- Every list of "what exists" must shrink when examples go: event types, OpenAPI paths and `webhooks`, AsyncAPI messages, MCP tools, Nest modules, BullMQ jobs, web routes and nav. A hand-kept list in any of them breaks K7 or drifts.
- Prisma 7 with `@prisma/adapter-better-sqlite3` 7.10.1 loses acknowledged writes under concurrency (P2: 0 of 500 survived an interactive rollback). Every api write, Better Auth included, must go through one guarded client.
- `user.created` cannot be raised from Better Auth hooks atomically at an acceptable cost (P1: 155 of 200 sign-ups failed with the atomic hook). It comes from a SQLite trigger, so one core event bypasses app code and zod.

Constraints honored: locked decisions in `spikes/core-arch/grounding.md`, ADR-0027 repository pattern, ADR-0030 default deny, ADR-0031 internal token, ADR-0035 SSRF, ADR-0042 event path, AGENTS.md rules.

## Usage (caller's view)

### README excerpt

```md
Add a webhook event:   add one `defineEvent` entry to packages/schemas/src/events/core.ts
                       (or packages/schemas/src/examples/events.ts for an example).
Raise it:              return `raise('<type>', data)` from a pure decision; your *.prisma-repository.ts
                       calls `appendEvents(tx, decision.events)` inside `db.transaction`.
Add an example:        put code under an `examples/` folder and list it in that app's src/examples.ts.
Remove all examples:   pnpm examples:remove, then run the printed migration step.
```

### Call site 1: E1 registers (apps/api/src/examples.ts)

```ts
export const examples: ApiExamples = {
  modules: [TasksModule, HolidaysModule, LiveTasksModule, TriageModule],
  jobs: [scanDueTasks, sendReminder],
};
```

`TasksModule` is a plain Nest module (`sketch/apps/api/src/examples/tasks/tasks.module.ts`). The E1 Prisma model goes in `apps/api/prisma/schema/examples/task.prisma`, the zod schemas in `packages/schemas/src/examples/tasks.ts`, the page in `apps/web/src/routes/examples/tasks.tsx`, the nav link in `apps/web/src/examples.ts`. Nothing in core names any of them.

### Call site 2: E5 raises `task.completed` in the task's transaction

```ts
// task.domain.ts (pure)
export function applyPatch(prev: Task, patch: TaskPatch, now: Date): Decision<Task> {
  ...
  const events = entersDone ? [raise('task.completed', { taskId, title, completedAt, ownerId })] : [];
  return { next, events };
}

// tasks.prisma-repository.ts
update(ownerId, id, decide) {
  return this.db.transaction(async (tx) => {
    const row = await tx.task.findFirst({ where: { id, ownerId } });
    if (!row) return null;
    const { next, events } = decide(toTask(row));
    await tx.task.update({ where: { id }, data: fromTask(next) });
    await appendEvents(tx, events);
    return next;
  });
}

// tasks.service.ts
this.repo.update(auth.userId, id, (prev) => applyPatch(prev, patch, now))
```

`raise('user.created', ...)` does not compile. `appendEvents(db.client, ...)` does not compile (`Tx` is branded). A replay of the same PATCH raises nothing (status unchanged), and the unique `eventKey` would drop it anyway.

### Call site 3: a new core event type

```ts
// packages/schemas/src/events/core.ts
'api-key.created': defineEvent({
  audience: 'owner', raisedBy: 'app',
  summary: 'An API key was created.',
  data: z.object({ keyId: z.string(), ownerId: z.string(), createdAt: z.iso.datetime({ offset: true }) }),
  key: (d) => d.keyId,
  subject: (d) => d.ownerId,
}),
```

That one entry gives: `raise('api-key.created', ...)` typing, the subscription enum in `POST /v1/webhook-endpoints`, fan-out routing (owner audience), payload parsing in the relay, fan-out and sender, and the OpenAPI `webhooks['api-key.created']` entry on the next `spec:generate`. Forgetting `subject` on an outbox event is a compile error.

## Shape

### Folder tree (core, plus the seams)

```
compose.yaml                        core services only; healthchecks (sketch/compose.yaml)
package.json                        build/test/typecheck/lint (+ check-migrations)/spec:*/examples:remove/secrets:scan
.oxlintrc.json                      no examples imports outside src/examples.ts; Prisma client only in db/ and *.prisma-repository.ts
scripts/
  examples-remove.ts                derives targets from the tree; rewrites every src/examples.ts to BLANK
  examples-remove.e2e.test.ts       K7 proof with scripts/fixtures/probe-example/
  check-migrations.ts               trigger-hazard guard for SQLite migrations
  fixtures/probe-example/           throwaway example that touches every seam (outside any `examples` dir)
packages/
  schemas/src/
    events/define.ts                EventDef, defineEvent (audience, raisedBy, data, key, subject)
    events/core.ts                  user.created, webhook.test
    events/catalog.ts               eventCatalog = { ...core, ...examples.events }; all derived types and parsers
    events/openapi-webhooks.ts      OpenAPI `webhooks` from the catalog
    socket-events.ts                socket event catalog (core empty) + live-push job schema
    jobs.ts                         fan-out-event job schema, queue names
    webhook-endpoints.ts            endpoint and delivery request/response schemas
    ids.ts                          branded UserId
    manifest.ts                     SchemaExamples + noExamples
    examples.ts                     the only importer of ./examples/
    examples/                       events.ts, socket-events.ts, tasks.ts, holidays.ts, ...
  nest-common/src/
    webhook-sender.ts               SSRF (assertWebhookUrl, ssrfDispatcher), signHeaders, sendWebhook
    http-exception.filter.ts        base filter; resilient HTTP client factory (E2 uses it)
    redis.ts                        ioredis factory, lazyConnect
apps/api/
  prisma/schema/core.prisma         OutboxEvent, ProcessedWebhook (+ auth.prisma from the Better Auth CLI)
  prisma/schema/examples/           example models (scalar ownerId, no relation)
  prisma/triggers/user_created_outbox.sql
  openapi.json, asyncapi.yaml       generated, committed
  src/main.ts                       bootstrap + Scalar at /docs (serves the committed openapi.json)
  src/app.ts                        buildApp(config): core modules + examples.modules; coreJobs table
  src/spec.ts                       spec:generate / spec:check, no Redis, no SQLite file
  src/config.ts                     parseConfig (pure), SPEC_ENV, readEnv(shape) for examples
  src/db/db.ts                      the SQLite safety layer: Db { client, transaction }
  src/auth/                         auth.ts (Better Auth), session.guard.ts (+ @Public, @CurrentUser), auth.controller.ts, totp-replay-guard.ts, password.ts
  src/outbox/                       decision.ts, outbox.repository.ts (interface + OUTBOX_STORE; shown inline in the sketch's outbox.prisma-repository.ts), outbox.prisma-repository.ts (appendEvents, PrismaOutboxRepository), outbox.jobs.ts (relay)
  src/jobs/jobs.ts                  JobDef table + JobRunner (BullMQ, no discovery)
  src/live/                         Socket.IO gateway (session handshake) + live-push consumer
  src/webhooks-in/                  verifyInbound + recordOnce (ProcessedWebhook)
  src/webhook-endpoints/            /v1/webhook-endpoints gateway to events
  src/internal/                     /internal/api-keys/verify
  src/health/                       GET /health
  src/manifest.ts                   ApiExamples + noExamples
  src/examples.ts                   the only importer of ./examples/
apps/events/
  prisma/schema.prisma              WebhookEndpoint, Delivery (attemptLog embedded)
  src/main.ts                       internal HTTP (token on every route): endpoints, test, deliveries, health
  src/worker.ts                     fan-out-event consumer + relay-deliveries tick (plain loops, no Nest)
  src/config.ts
  src/endpoints/endpoints.ts        service contract, MAX 5, operator endpoint plan
  src/deliveries/fan-out.ts         planFanOut, recipientsFilter (pure)
  src/deliveries/attempt.ts         retry schedule, nextState (pure), claim contract
apps/mcp/src/
  main.ts                           node:http + SDK Streamable HTTP; allTools = core + examples.tools
  auth.ts                           Origin/Host check, API key via api, JWT via JWKS, PRM
  tools.ts                          ToolDef, whoami
  manifest.ts, examples.ts
apps/web/src/
  routes/                           index, sign-in, settings/security, settings/webhooks, settings/api-keys
  routes/examples/                  example pages (deleted by removal)
  api/gen/, api/mutator.ts          orval output + fetch mutator
  manifest.ts, examples.ts          nav links
examples/compose.examples.yaml, examples/tracker-stub/
```

Every app and package with examples has the same pair: `src/manifest.ts` exports the manifest type and `noExamples`, and `src/examples.ts` exports `examples`. The removal script relies on that pair and fails loudly when a `src/examples.ts` has no sibling `noExamples`.

### Data shapes

**api SQLite** (`sketch/apps/api/prisma/schema/core.prisma`):
- Better Auth tables, generated by its CLI: `user`, `session`, `account`, `verification`, `twoFactor`, `passkey`, `apikey`, OAuth application, access token and consent tables, `jwks`.
- `OutboxEvent { id, eventId @unique, eventType, eventKey @unique, ownerId, payload (data only, JSON text), status pending|handed_off|invalid, attempts, lockedUntil NOT NULL default now, createdAt, handedOffAt?, error? }`.
- `ProcessedWebhook { webhookId @id, sender, receivedAt }`.

**events Mongo** (`sketch/apps/events/prisma/schema.prisma`):
- `WebhookEndpoint { id, scope owner|operator, ownerId?, url, secrets[], eventTypes[], active, disabledAt?, createdAt }`.
- `Delivery { id, webhookId @unique, eventId, eventType, eventKey, endpointId, ownerId?, payload Json (full envelope), status pending|delivered|dead, attempts, nextAttemptAt, lockedUntil, claimToken?, attemptLog AttemptLogEntry[], deliveredAt?, createdAt }`, `@@unique([eventKey, endpointId])`.

**The event catalog** (`packages/schemas/src/events/`) is one object. Each entry is `{ audience, raisedBy, data, summary, key, subject }`. Everything else is derived from it:

| Consumer | Derived from the catalog | File |
|---|---|---|
| App code raising events | `AppEventType` (raisedBy `app`), `raise()`, `EventDraft` | `catalog.ts` |
| Outbox row | `eventKeyOf` (`<type>:<key(data)>`), `subjectOf` -> `ownerId` | `outbox.prisma-repository.ts` |
| Relay (api) | `parseEvent(type, data)`: ok, `unknown_type` (skip), `bad_data` (mark invalid) | `outbox.jobs.ts` |
| Subscriptions | `OwnerEventType`, `subscribableEventTypes` zod enum | `webhook-endpoints.ts` |
| Fan-out (events) | `audienceOf` -> `recipientsFilter` | `fan-out.ts` |
| Payload bytes | `toWebhookPayload` (one envelope builder) | `catalog.ts` |
| OpenAPI `webhooks` | `openApiWebhooks()` (P3 way A) | `openapi-webhooks.ts` |
| K7 shrink | the catalog spreads `examples.events`; BLANK makes it `{}` | `examples.ts` |

The socket events follow the same pattern (`socket-events.ts` -> generated `asyncapi.yaml`). Typecheck evidence (observed, this run): `tsc --noEmit` on `packages/schemas` passed with examples present and again after simulating removal in a temp copy. The `@ts-expect-error` cases that hold are raising `user.created` from app code, raising `webhook.test`, a user subscribing to `user.created`, wrong `task.completed` data, an outbox event without `subject`, and `appendEvents` without a `Tx` (`typecheck/`, `sketch/packages/schemas/src/events/catalog.type-test.ts`).

### Who receives `user.created`

Decision: **the operator endpoint.** `user.created` has `audience: 'operator'`. It goes only to one endpoint row with `scope: 'operator'`, configured by the deployer in events env (`OPERATOR_WEBHOOK_URL`, `OPERATOR_WEBHOOK_SECRET`, `OPERATOR_WEBHOOK_EVENTS`). events reconciles it at boot as one idempotent upsert by the fixed id `OPERATOR_ENDPOINT_ID`. Unset env deactivates the row. SSRF checks run at boot and at every send. Users cannot subscribe to operator events: the zod enum and the `OwnerEventType` type both exclude them.

Why:
- The new user has no endpoints, and any other user's endpoint must not learn of a stranger's sign-up (email in the payload). So owner fan-out has no correct recipient.
- Prior art (fetched 2026-12-22). Stripe Connect has account-scoped and connected-account-scoped endpoints (source, https://docs.stripe.com/connect/webhooks, section "Connect webhooks"): "When you create a webhook in Workbench, assign the scope by setting **Events from** to **Your account** or **Connected accounts**." GitHub Apps (source, https://docs.github.com/en/webhooks/types-of-webhooks, "GitHub App webhooks"): "Each GitHub App has a single webhook that is automatically created by GitHub." Clerk (source, https://clerk.com/docs/guides/development/webhooks/overview): "When an event occurs, Clerk will send an HTTP `POST` request to your webhook endpoint configured for the event type", with endpoints made "on the **Webhooks** page in the Clerk Dashboard". The page does not say who receives `user.created`. That it goes to the developer, not to end users, is my reading of the Dashboard setup (inferred).
- No admin UI exists (SPEC 1), so env is the only operator surface. This changes SPEC 7.4 step 4: recipients now depend on audience. It needs the owner's yes (open question 1).

### SQLite safety layer and the one write API

`sketch/apps/api/src/db/db.ts`. `createDb(opts)` returns `Db { client, transaction, close }`. Four guards come from P2 "Data favors":
1. A FIFO lock wraps every adapter query and transaction. It drops on adapter 7.11 via the `useAdapterLock` config.
2. `DELETE FROM _prisma_migrations WHERE 0` runs as the first statement of each transaction. P2 showed `BEGIN IMMEDIATE` wedges on 7.10.1 (#30881).
3. `ROLLBACK` runs when `COMMIT` throws (#29933).
4. A client extension with AsyncLocalStorage throws `OUTER_CLIENT_IN_TX` when the outer client is used inside a transaction. The transaction starts on the unextended base client, as P2 requires.

`client` is typed and proxied without `$transaction`. That makes `db.transaction` the only way in, so guard 4 always applies. The limit P2 found ("covers only transactions started through the helper") is closed by construction, not by a lint. Better Auth gets the same `db.client` with `transaction: false`.

The one write API: a pure function returns `Decision<T> = { next, events: EventDraft[] }`. The feature's `*.prisma-repository.ts` runs read, decide and write in `db.transaction`, then calls `appendEvents(tx, events)`. `appendEvents` is `INSERT ... ON CONFLICT("eventKey") DO NOTHING`. A replay is a no-op and does not abort the caller's transaction. Any other failure rolls back the business row (E5 rollback scenario). Times are bound as JS `Date` parameters, never SQL `datetime()` (P2 Q2a hazard).

`user.created` uses the trigger instead (`sketch/apps/api/prisma/triggers/user_created_outbox.sql`, the P1 SQL plus `name`). Two structural checks guard it:
- `scripts/check-migrations.ts` runs in `pnpm lint`. It fails any migration that rebuilds `user` or `OutboxEvent` without `DROP TRIGGER IF EXISTS` first and the canonical `CREATE TRIGGER` last.
- An integration test signs up and parses the real row with `eventCatalog['user.created'].data`, so trigger SQL drift fails a test. It also checks that the trigger exists in `sqlite_master`.

A row whose data fails the parse at relay time becomes `status: invalid` (terminal, error log). A row of an unknown type (an example was removed while rows were pending) is marked `handed_off` with no job.

### Event path (relay, fan-out, delivery)

- **api relay.** `relay-outbox-events` ticks every 1 s and drains up to 500 rows per tick, so throughput is not capped at 1 event/s. Each row goes through these steps:
  1. Claim it with the SPEC 7.4 `UPDATE ... WHERE id = (SELECT ...) RETURNING`, 5 s lease (observed 200/200 exactly-once across 2 processes, P2 Q2b).
  2. Run `relayStep` (pure).
  3. Call `queue.add('fan-out-event', job, { jobId: eventId })`.
  4. Call `markHandedOff` only while this run still holds the claim (match on `lockedUntil`).
  5. Purge `handed_off` rows older than 7 days.

  A crash between steps 3 and 4 re-adds the job after the lease with the same job id.
- **events fan-out.**
  1. `planFanOut(job.data)` is pure. It parses the job and the event, then builds the recipient filter from `audience`.
  2. `activeEndpointIds(filter)` lists the matching endpoints.
  3. One `create` per delivery, with no transaction. A `P2002` on `(eventKey, endpointId)` means the row already exists, and it is counted as a duplicate. This unique key is the real guard; the BullMQ job id is not (P2 Q2c). A duplicate-key error inside a Mongo transaction aborts the whole transaction, so "skip a duplicate inside one `$transaction`" (SPEC 7.4 step 4) cannot work. A crash halfway is repaired by the job retry, which converges to the same rows. This is the second change to SPEC 7.4 (open question 1b).
- **events delivery relay.** The worker tick drains with concurrency N. Each delivery goes through these steps:
  1. Claim it with `findFirst` + `updateMany`, a 60 s lease (longer than the 15 s send timeout) and a fresh `claimToken`.
  2. Run `sendWebhook`, which never throws.
  3. Compute `nextState` (pure).
  4. Run `finish` only while the `claimToken` still matches, so a sender that lost its lease cannot overwrite.

  The retry schedule is the Standard Webhooks example: 10 slots, `RETRY_SCHEDULE_MS`. `410` sets the delivery dead and disables the endpoint. SSRF errors set it dead with no retry. The test-only schedule override is refused in production.
- **`webhook.test`.** `POST /v1/webhook-endpoints/{id}/test` (api) forwards to events `/internal/endpoints/:id/test`. That writes one `Delivery` directly, and the same relay sends it.
- **SSRF.** `assertWebhookUrl` runs at registration, at URL update, at operator boot and before each send. `ssrfDispatcher` validates at connect time and pins the checked IP. `redirect: 'error'`. This is the sec-hardening 2.2 code, which refused 16/16 attacks and blocked DNS rebinding (observed there).

### Auth

- **`SessionGuard`** is global. The pure `decide(path, isPublic)` returns `internal_token`, `allow` or `session`. `@Public()` also writes `security: []` on the OpenAPI operation, so K2 reads public status from `openapi.json` alone. The swagger mechanism for an empty requirement is unverified; the fallback is to write it in `spec.ts` from the same metadata.
- **Internal token** is compared with `timingSafeEqual`. events checks it on every route (no `@Public` in events).
- **Better Auth** (`auth.ts`):
  - Imports and option placement are copied from `spikes/sec-hardening/src/c-auth.ts`, where each option changed the observed result. `mcp` comes from `@better-auth/mcp`, and its options are top level, not nested. `disabledPaths: ['/token']`.
  - argon2id m=19456,t=2,p=1.
  - Cookie cache off.
  - `twoFactor` plus `totpReplayGuard`, the sec-hardening 4.5 hook (40/40 replays rejected, observed there).
  - `passkey` with `rpID = PASSKEY_RP_ID`, the registrable domain of the web origin (not api's host).
  - The client IP for the limiter is `x-client-ip`, which the auth controller overwrites with Fastify's `req.ip` (trustProxy applied). It never reads `x-forwarded-for` directly, because a client could set that header.
  - `genericOAuth` mock OIDC with explicit browser-facing and server-facing URLs.
  - `jwt({ disableSettingJwtHeader: true })`.
  - `mcp({ resource, loginPage, consentPage, accessTokenExpiresIn, refreshTokenReuseInterval: 0, allowDynamicClientRegistration: false })`.
  - `apiKey({ prefix: 'rnb_', rateLimit: 600/min })`: raised, not disabled.
- **`/internal/api-keys/verify`** returns `{ userId, keyId }` or 401.
- **mcp** (`apps/mcp/src/auth.ts`):
  1. `checkOriginHost` returns 403 for a bad Host or Origin.
  2. With no bearer, it returns 401 with `WWW-Authenticate` naming mcp's PRM URL.
  3. An `rnb_` bearer is checked at api `/internal/api-keys/verify`.
  4. Any other bearer is a JWT, checked with `jwtVerify` against `createRemoteJWKSet(internal JWKS URL)` with the public `issuer` and `audience = resource URL`.

  Cookies are ignored. The PRM is served by mcp itself.

### K5, K6, K7

- **K5.** `buildApp(loadConfig('spec'))` builds the Nest app with `SPEC_ENV` (in-memory SQLite URL, unreachable Redis host) and never calls `init()`. That works because of the connection rule in `app.ts`: no connection is opened in a constructor or a factory; `createDb` is lazy; ioredis uses `lazyConnect`; BullMQ workers start in `onApplicationBootstrap`.
  - `spec:generate` writes `openapi.json` (`webhooks` from the catalog, internal controllers excluded with `@ApiExcludeController`) and `asyncapi.yaml` (from the socket catalog).
  - `spec:check` diffs JSON paths and exits 1 with `changed: <pointer>`.
  - Scalar at `/docs` serves the committed file.
  - orval reads `apps/api/openapi.json` into `apps/web/src/api/gen/`. Orval against a document with `webhooks` is untested (P3).
  - The K5 "every live route appears" check excludes: `/api/auth/*`, `/.well-known/*`, `/internal/*`, `/docs*`, `/socket.io/*`, and Fastify's auto `HEAD` routes.
- **K6.**
  - `compose.yaml` has healthchecks for every service. Redis runs with AOF. Mongo is healthy only as a writable primary.
  - One-shot `api-migrate` (`prisma migrate deploy`, which also creates the trigger) and `events-db-push` (`prisma db push`, which creates the unique `(eventKey, endpointId)` index) run before api, events and worker start. Test setup runs the same two steps.
  - The events healthcheck sends the internal token, because every events route requires it (K2).
  - `JobRunner.reconcile()` runs on every ioredis `ready`, so schedulers come back after a Redis restart even without AOF. Stale schedulers are removed at boot only, so a rolling deploy cannot delete a newer version's scheduler. The tick dispatcher runs with concurrency equal to the number of ticks, so a slow example tick cannot stall the relay.
  - `/health` checks SQLite and Redis.
  - The worker health is a heartbeat file.
  - The secret scan is `pnpm secrets:scan` (gitleaks in Docker; image version untested).
- **K7.** The removal contract is in `scripts/examples-remove.ts` header:
  1. Delete every dir named `examples` under `apps/` and `packages/` (derived by search), plus `<root>/examples`. The root is not searched recursively, so the probe fixture under `scripts/fixtures/` survives.
  2. Rewrite every `src/examples.ts` to BLANK, which requires a sibling `noExamples`.
  3. Delete `routeTree.gen.ts`.
  4. Regenerate specs and the orval client through turbo (`turbo run spec:generate generate`), which builds `@repo/schemas` first.
  5. Print the migration step.

  The script is idempotent. BullMQ ticks share one `api-schedules` queue. At boot, any scheduler whose tick is no longer in the table is removed, so a removed example leaves no live scheduler in Redis.

  **Proof now** (`scripts/examples-remove.e2e.test.ts`) uses the throwaway `scripts/fixtures/probe-example/`. It touches every seam: a Nest module, a tick job, a Prisma model, an event, a socket event, an MCP tool, a web route, nav and a compose service.
  1. Inject the fixture into a temp copy and assert the specs and tool list grew.
  2. Remove, then run build, typecheck, lint and test.
  3. Assert the specs shrank and that tools list exactly `whoami`.
  4. Assert the tree equals the pristine copy.
  5. Rerun removal: no diff.

  When E1 lands, the same test runs on real examples.

### Interface depth

The public surface a feature author learns is five names:
- `defineEvent`
- `raise`
- `Decision`
- `db.transaction` + `appendEvents`
- the app's `examples` manifest

Behind them sit the lock, lock-first, commit guard, outer-client check, idempotent outbox insert, claim and lease, catalog parsing at three boundaries, audience routing, signing, SSRF pinning, the retry state machine, spec derivation and removal. Transport types (BullMQ `Job`, Prisma rows, Fetch `Request`) stay inside the store and runner files. Per `boundary-discipline`, data is parsed at each boundary (`parseEvent` in the relay, fan-out and sender; `fanOutEventJob.parse`; `parseConfig`), and the pure functions trust types. Per `model-the-domain`, the catalog is a registry and the delivery is a state machine (`nextState`), not branches spread over files. Per `type-system-discipline`, `Tx` and `UserId` are branded, and the type system rejects an app-raised `user.created`, a user subscription to an operator event, and an outbox event without a subject. Per `make-operations-idempotent`, every step re-runs to the same end state: `ON CONFLICT DO NOTHING`, job id = event id, unique `(eventKey, endpointId)`, claim-token finish, operator upsert by fixed id, scheduler reconcile, and a removal script that is a no-op on rerun. Per `encode-lessons-in-structure`, the P1 trigger hazard and P2 outer-client hazard are checks and types, not doc lines.

## Synthesis decision

To be filled by arena.

## Tradeoffs accepted

- We accept a hand-written `src/examples.ts` per app (6 small files) in exchange for no runtime discovery. The removal script derives which files to rewrite and fails if one lacks `noExamples`.
- We accept that the trigger writes `user.created` outside zod in exchange for 200/200 atomic sign-ups at 2.8 s (P1). The guard is a parse test on a real row plus `status: invalid` at relay time.
- We accept one shared `api-schedules` queue (SPEC 7.3 lists per-job queues) in exchange for self-cleaning schedulers after removal. Consumer queues (`live-push`, `fan-out-event`, `send-reminder`) keep their own names.
- We accept a 60 s delivery lease in exchange for no double send while a 15 s send is in flight. A crashed sender's delivery waits up to 60 s.
- We accept that the events worker is plain code, not Nest, in exchange for a two-loop file a reader can trace. events HTTP stays Nest for the guard and Fastify setup.
- We accept the operator endpoint in env, not in a UI, in exchange for no admin surface (SPEC non-goal). Changing it needs a restart.

## Alternatives considered

- **DiscoveryService registries** (`@WebhookEvent()`, `@McpTool()`, `@nestjs/bullmq` processors). The interface is smaller for authors, but the lists exist only at runtime. Spec generation then needs a full init, and removal leaves no file to rewrite. It hides the registration and exposes a lifecycle dependency to every caller. It lost on "derive, don't discover".
- **Better Auth atomic `before` hook for `user.created`.** This would be one code path for all events, through zod. It lost on evidence: 155 of 200 failures at default options, 9.0 s vs 2.8 s, and not every create path is covered (P1).
- **Owner fan-out for `user.created` to the new user's own endpoints.** It keeps SPEC 7.4 unchanged, but no endpoint can exist at sign-up time, so the K3 scenario could never deliver. Fanning out to all users' endpoints leaks sign-ups.
- **A generated `catalog.gen.ts` that the removal script regenerates.** It avoids the merge line. It adds a generator whose output equals a one-line spread. Rejected under `laziness-protocol`.

## Open questions and risks

1. Two changes to SPEC 7.4 step 4 need your yes.
   a. Do you accept the operator endpoint (env-configured, audience-routed) as the recipient of `user.created`? K3 "Sign-up raises user.created" would then read "Given the operator endpoint subscribes to user.created".
   b. Do you accept per-row delivery inserts with no Mongo transaction? A duplicate key aborts a Mongo transaction, so the SPEC wording cannot skip one row inside it.
2. Better Auth on top of the guarded client (lock, lock-first, extension proxy) is untested (P2 "Not tested"). Should the first build unit be the K1 suite on it?
3. With DCR off, how does an MCP client get a client id for K4 OAuth tests? A seed script that inserts a trusted client is my plan. It is untested (sec-hardening 4.4).
4. The mock OIDC image and the split browser/server URLs are untested. Is a different mock provider preferred?
5. Is `--from-migrations` acceptable for the printed removal step (no live DB needed), or only the observed `--from-config-datasource`?
6. Risk: `ApiSecurity({})` may not emit `security: []`. The fallback is a post-pass in `spec.ts`.
7. Risk: whether BullMQ's `Queue` constructor connects to Redis was not checked (no bullmq install found in the prototypes). The design avoids the question: queues are created on first use, after bootstrap.
8. Risk: two api processes on one SQLite file with Better Auth writes are untested end to end. P2 covered relay plus task updates only.

## Next implementation step

Build `packages/schemas` (catalog, type tests) and `apps/api/src/db/db.ts` with the P2 tests ported to Vitest. Then run the K1 sign-up and trigger-parse test on the guarded client.

## Scenario map (K1-K7, 29 scenarios)

SPEC section 8 says 28 core scenarios. The Gherkin has 29 (K1 6, K2 2, K3 7, K4 4, K5 4, K6 3, K7 3), so this map follows the Gherkin.

| Scenario | Proving test file | Code under test |
|---|---|---|
| K1 TOTP code replay is rejected | `apps/api/test/auth/totp-replay.int.test.ts` | `src/auth/totp-replay-guard.ts` |
| K1 Signed-out cookie is refused | `apps/api/test/auth/sign-out.int.test.ts` | `auth.ts` cookieCache off, `session.guard.ts` |
| K1 Password stored as argon2id | `apps/api/test/auth/password.int.test.ts` | `src/auth/password.ts` |
| K1 Sign in with 2FA in the browser | `apps/web/e2e/sign-in-2fa.spec.ts` (+ axe) | web `/sign-in`, api auth |
| K1 Sign in with a passkey | `apps/web/e2e/passkey.spec.ts` (CDP virtual authenticator) | web `/settings/security`, `passkey()` |
| K1 Sign in with a social account | `apps/api/test/auth/oidc.int.test.ts` (mock OIDC container) | `genericOAuth` config; trigger fires on OAuth create |
| K2 Every private route needs a session | `apps/api/test/boundary/default-deny.int.test.ts` (reads `openapi.json`, operations without `security: []`) | `session.guard.ts` |
| K2 events not reachable without the internal token | `apps/events/test/internal-token.int.test.ts` | events global token guard |
| K3 SSRF targets are refused | `packages/nest-common/test/ssrf.int.test.ts` (16 URLs, register + forced send, canary) | `webhook-sender.ts`, `endpoints.ts` |
| K3 DNS rebinding between check and send | same file, custom `lookup` | `ssrfDispatcher` |
| K3 Two relays, no duplicate sends | `apps/events/test/relay-two-workers.int.test.ts` (2 worker processes, 200 deliveries) | `worker.ts`, `attempt.ts` claim |
| K3 Sign-up raises user.created through the api outbox | `apps/api/test/events/user-created.int.test.ts` (+ runs in the K7 job after removal) | trigger, relay, fan-out operator route |
| K3 Test delivery is signed and verifiable | `apps/events/test/webhook-test.int.test.ts` | `endpoints.ts` sendTest, `signHeaders` |
| K3 Receiver down, then up | `apps/events/test/retry.int.test.ts` (`DELIVERY_RETRY_SCHEDULE_MS=0,50,50,50`) | `nextState`, sender |
| K3 410 disables the endpoint | same file | `nextState` 410 branch, `finish` |
| K4 OAuth token checks | `apps/mcp/test/oauth.int.test.ts` | `mcp/src/auth.ts` |
| K4 Refresh token reuse | `apps/api/test/auth/mcp-refresh.int.test.ts` | `mcp()` `refreshTokenReuseInterval: 0` |
| K4 Access token expires | `apps/mcp/test/token-expiry.int.test.ts` (`MCP_ACCESS_TOKEN_TTL_S=60`) | `auth.ts` + mcp JWT verify |
| K4 DCR is off | `apps/api/test/auth/dcr.int.test.ts` | `allowDynamicClientRegistration: false` |
| K5 Spec drift fails CI | `apps/api/test/spec/drift.int.test.ts` (temp copy, rename a field, `spec:check` exit 1 + path) | `src/spec.ts` |
| K5 Spec is complete and clean | `apps/api/test/spec/complete.int.test.ts` (Spectral oas + asyncapi; live Fastify routes minus exclusions) | `spec.ts`, `app.ts` |
| K5 Webhooks are documented | `apps/events/test/webhook-test.int.test.ts` validates the delivered body with ajv against `openapi.json` `webhooks['webhook.test']` | `openapi-webhooks.ts` |
| K5 Docs page loads | `apps/web/e2e/docs.spec.ts` | `main.ts` Scalar |
| K6 Clean start | `e2e/compose-clean-start.spec.ts` (repo root, Playwright) | `compose.yaml` healthchecks |
| K6 Container restart | `apps/api/test/ops/redis-restart.int.test.ts` | `JobRunner.reconcile`, `/health` |
| K6 No secret in git | `pnpm secrets:scan` step in `pnpm ci` | gitleaks |
| K7 Repo builds and runs with no examples | `scripts/examples-remove.e2e.test.ts` (probe fixture now; real examples after E1) + compose run on the removed copy | `scripts/examples-remove.ts` |
| K7 Core never imports an example | `scripts/lint-boundary.test.ts`: Oxlint on the repo (0 findings), plus planted bad imports in a temp copy expecting exactly their findings (the same check ran on the sketch this run) | `.oxlintrc.json` |
| K7 Specs shrink with the examples | `scripts/examples-remove.e2e.test.ts` (openapi paths, `webhooks`, `pnpm --filter mcp tools:list` = `whoami`) | catalog merge, manifests |

## Evidence from this run

- **Typecheck.** `tsc --noEmit` (TypeScript 5.9.3, zod 4 from `spikes/core-p3/app/node_modules`) ran over `sketch/packages/schemas`, `typecheck/outbox-types.ts` and `typecheck/append-events.ts`. The last file mirrors the body of `appendEvents`. It exited 0 with examples (observed).
- **Removed state.** In a temp copy with `packages/schemas/src/examples/` deleted and `examples.ts` set to BLANK, the same check exited 0 (observed). Here `EventDraft` is `never`.
- **Negative control.** Without the `OutboxCatalogEvent` widening, the removed state fails with `TS2339: Property 'type' does not exist on type 'never'` (observed). So the check does catch the core-only case.
- **Oxlint.** Oxlint 1.98.0 ran with `sketch/.oxlintrc.json` on a temp copy of `sketch/` with two planted files. It reported exactly 2 errors: the core file that imports `./examples/...` and the core file that imports the generated Prisma client (observed). It flagged 0 legal imports: the `src/examples.ts` files, example files importing `@repo/schemas/examples/*`, `db.ts`, and the outbox repository.
- **Not compiled.** Nothing else in `sketch/` was compiled. The Nest, Prisma, Better Auth and BullMQ code is signatures and pseudocode.
