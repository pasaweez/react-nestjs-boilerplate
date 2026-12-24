# Candidate 1: Nest-native core (K1-K7)

Sketches are in `sketch/`. They are not compiled. "Observed" means a prototype or spike showed it. "Inferred" means nothing ran it.

## Problem

Build a core that stays whole when every example is deleted, and that lets an example add a REST module, a webhook event, a live event and an MCP tool without core edits beyond one registry line. Constraints that shape it: SQLite through Prisma 7 loses writes without a guard (P2); `user.created` cannot be made atomic through Better Auth hooks (P1); events has no catalog of its own and no access to api's database; only `*.prisma-repository.ts` uses Prisma; the outbox must commit with the business row.

## Usage (caller's view)

An example is a Nest module. It joins the app by one entry in `apps/api/src/examples.ts`.

```ts
imports: [OutboxModule.forFeature([taskCompleted]), LiveModule.forFeature([taskChanged])]
```

That line registers the events. The OpenAPI `webhooks` block, the subscribable names and the AsyncAPI file follow from it.

To raise an event, do it inside a write transaction, in a repository or in a callback the repository runs:

```ts
this.prisma.transaction(async (tx) => {
  /* business write with asPrismaTx(tx) */
  await this.outbox.raise(tx, taskCompleted, { ownerId, eventKey, data });
});
```

`raise` needs a `Tx`, and only `transaction()` makes one. Full call sites: `sketch/call-sites/` (E1 registration, E5 producer, new core event).

## Shape

**Data first.** api: `OutboxEvent` (state `pending` -> `handed_off`, lease in `lockedUntil`, unique `eventKey` and `eventId`), `ProcessedWebhook`, Better Auth tables. events: `WebhookEndpoint`, `Delivery` with embedded `attemptLog`, unique (`eventKey`, `endpointId`). The catalog entry is `EventDef {type, data (zod), source: app|trigger|test, audience: user|system}`. No production data exists, so sizes are not measured; every claim query is index-backed, and handed-off outbox rows are deleted after 7 days.

**One catalog, four uses** (per model-the-domain).

| Use | Derivation |
|---|---|
| Outbox payload validation | `raise` parses with `def.data`; an unregistered `def` throws |
| Subscription names | `subscribable(catalog.all(), audience)`; api validates; events stores opaque strings |
| OpenAPI `webhooks` | `webhooksBlock(catalog.all())` passed to `createDocument` (observed in P3) |
| K7 shrink | the definition leaves with the example's module, so the three above shrink |

**Collection.** `forFeature` adds a value provider holding the definitions. `EventCatalog` finds them with `DiscoveryService` on first use. It does not depend on `onModuleInit`, so spec generation sees the same catalog as a running app (inferred; first thing to check).

**Invariants in types** (per type-system-discipline). `Tx` is opaque and Prisma-free, so a producer can pass it without importing Prisma. `$transaction` is absent from the `Db` type. `raise` accepts only `source: 'app'`, so `user.created` cannot also be raised by code. `next()` returns a union, so a delivery cannot be both retried and dead.

**Boundaries** (per boundary-discipline). Parse at HTTP (Standard Schema pipe), at `raise`, at job consumption in events, at inbound webhooks. Retry policy, state change and spec building are pure functions.

**SQLite safety** (parts observed in P2; the extension check never ran together with the Q1 load or the two-process run, the COMMIT failure was injected, and NestJS wiring is untried. `sqlite-guard.test.ts` runs them combined): `common/sqlite/guarded-adapter.ts` (FIFO lock, write-lock-first, COMMIT guard) and `prisma.service.ts` (outer-client extension). Better Auth receives the same guarded client; that pairing was not tested.

**Repeat safety** (per make-operations-idempotent). Outbox upsert on `eventKey`; BullMQ `jobId = eventId`; `Delivery` unique key, which is the real guard (P2: a removed job can be re-added); delivery settle is conditional on the held lease; removal script is a no-op the second time.

**Depth.** A feature author learns `forFeature`, `transaction`, `raise`, `publish`, `@Public()`. Hidden behind them: locking, leases, the relay, fan-out, signing, retry, SSRF, spec generation.

**Does not do:** an events-side registry, an in-process event bus, a generic repository, a plugin loader, stdio transport for mcp.

## Synthesis decision

Left for the arena step.

## Tradeoffs accepted

- We accept runtime discovery in exchange for one registration line. A forgotten `forFeature` fails on the first `raise` and rolls back, not at compile time.
- We accept a second trigger copy of the `user.created` shape in SQL, in exchange for atomic sign-up; a test parses a trigger-written row with the zod schema.
- We accept that E1 imports E5's producer module directly. Examples are removed together, so a hook mechanism between them would have one user.
- We accept an 8-line "empty registry" template per registry inside the removal script. An unknown registry stops the script before it deletes anything.
- We accept that every SQLite call is serialized. P2 saw no cost above noise at 2,000 inserts.
- We accept that fan-out adds nothing for an endpoint created between a first fan-out and its replay.
- `orval` output and the route tree are generated at build and not committed. This needs a web-level turbo `generate` override (see `sketch/apps/web/core.ts`), or cached output goes stale.
- We accept that `auth/` imports the Prisma client for Better Auth's adapter. This deviates from ADR-0027 and AGENTS.md and needs a line in both.

## Alternatives considered

- **Exported arrays** (`examples.ts` exports `{modules, events, liveEvents, tools}`, no discovery). Smaller and compile-time visible. Lost: an example then has to be listed in several arrays, and a module can be present while its events are not.
- **`@nestjs/event-emitter` domain events, outbox listener.** Hides the producer well. Lost: the listener cannot be forced into the caller's transaction, which is the one invariant that matters.
- **Prisma client extension that writes outbox rows from model writes.** No call to forget. Lost: the event meaning (`status` became `done`) sits in hidden query inspection.

## Open questions and risks

1. **SPEC contradiction.** 7.4 fans out to the event owner's endpoints, and a new user owns none. Default here: the trigger writes `ownerId = 'system'`, `user.created` has audience `system`, and an operator registers endpoints through `/internal/webhook-endpoints` with the internal token. Is that the intent?
2. Additions not in SPEC: `GET /v1/webhook-event-types`, `/internal/webhook-endpoints`. `asyncapi.yaml` is generated, not hand-written, or it cannot shrink. Accept?
3. K5 says only `/internal` and `/api/auth` may be missing from `openapi.json`. `/docs` and `/.well-known/*` are also live routes; the test excludes them by name. Accept?
4. Not verified: `DiscoveryService` sees value providers before `init()`; `@nestjs/bullmq` and `@nestjs/swagger` on an un-initialised app without Redis; distinct dynamic modules per `forFeature` call in Nest 12. If discovery fails, fall back to `onModuleInit` plus `app.init()` in the generator.
5. DCR is off, so MCP OAuth tests must create a client another way (server-side admin call). No spike did this.
6. Mock OIDC image, gitleaks image and AsyncAPI lint of a document with zero messages are unchosen or untried.
7. Sign-up writes use `transaction: false`, so user and account rows can split on an account failure (P1). The trigger keeps user and outbox together only. Is that acceptable?
8. Events is unaware of removed types; old subscriptions to `task.completed` stay and never fire.

## Next implementation step

A walking test: boot `AppModule` without `init()`, with one `forFeature` definition, and assert it appears in `createApiDocument(app).webhooks`; then port the P2 guard with its tests.

---

## Module map

```
apps/api/src/
  main.ts                bootstrap: rawBody true, trustProxy from config, /docs
  app.module.ts          core modules + ...examples
  examples.ts            registry (empty now)
  config.ts              only process.env reader; readEnv(schema)
  common/                session.guard, public.decorator, tx.ts, exception filter, throttler setup
  common/sqlite/         guarded-adapter, prisma.service, sqlite.module
  auth/                  auth.ts, totp-replay-guard, auth.controller (forwarder), auth.module
  users/                 GET /v1/me
  outbox/                event-catalog, outbox.module, service, repository, prisma-repository, relay.processor
  webhooks/              endpoints + system-endpoints controllers, events.client, inbound, processed-webhook repo
  live/                  module, publisher, gateway, live-push processor
  internal/              api-keys verify
  health/                GET /health (public)
  openapi/               document, asyncapi, generate, check
  examples/              (empty now)
apps/api/prisma/schema/  auth.prisma, core.prisma, examples/*.prisma
apps/events/src/
  main.ts                HTTP, InternalTokenGuard global
  worker.ts              fan-out-event consumer, delivery relay, /health
  endpoints/             controller, service, repository, prisma-repository
  deliveries/            repository, prisma-repository, next-state, sender
  jobs/fan-out-event/, jobs/relay-deliveries/
  ssrf/  prisma/  config.ts        (no examples.ts)
apps/mcp/src/            main, server, tool, auth, api-client, config, tools/whoami, examples.ts
apps/web/src/            routes/{__root,index,sign-in,settings/*}, features/, api/{mutator,gen}, lib/auth-client
packages/schemas/src/    events/{define,core}, jobs/, webhooks, users; examples/ via "./examples/*" export
packages/nest-common/src/ filter, redis, webhook-signature, http-client (with E2)
scripts/                 examples-remove.mjs, inject-fixture.mjs, fixtures/probe/, secret-scan
examples/                (root; arrives with E6, not a workspace package)
```

Root scripts added: `examples:remove`, `spec:generate`, `spec:check`, `secret:scan`, `test:repo` (runs `scripts/test/`; kept out of `pnpm test` because K7.1 runs `pnpm test` inside its copy).

Lint: `no-restricted-imports` bans `**/examples/**` everywhere except files inside an `examples/` folder and `src/examples.ts`; bans the generated Prisma client and `common/sqlite` outside `*.prisma-repository.ts`, `common/sqlite/`, `auth/`, `app.module.ts` (imports `SqliteModule` only). `ignorePatterns` adds `scripts/fixtures/**`, `src/generated/**`, `src/api/gen/**` and `routeTree.gen.ts`.

### Compose

| Service | Notes | Health |
|---|---|---|
| web | static build | HTTP `/` |
| api | runs `prisma migrate deploy` then starts; SQLite volume | `/health` |
| events | HTTP, no published port | `/health` |
| worker | events image, `worker.ts` | `/health` |
| mcp | | `/health` |
| redis | `--appendonly yes`, volume | `redis-cli ping` |
| mongo | replica set, initiated by its healthcheck | `rs.status()` |
| oidc-mock | image to be picked | HTTP |

Schedulers are upserted on boot and on Redis `ready`. A wiped Redis loses jobs already handed off; persistence covers restarts, not loss of the volume.

## Scenario map

Paths are relative to each app. **XP** = `scripts/test/cross/`, one harness that spawns the built api, events, worker and mcp with Testcontainers (Redis, Mongo replica set) and a temp SQLite file; run by `test:repo`. SPEC says 28 core scenarios; the text holds 29, all listed.

| # | Scenario | Test file | What proves it |
|---|---|---|---|
| K1.1 | TOTP replay rejected | `api/test/auth-totp.test.ts` | `auth/totp-replay-guard.ts`, 20 users |
| K1.2 | Signed-out cookie refused | `api/test/auth-session.test.ts` | cookie cache off |
| K1.3 | argon2id hash | `api/test/auth-password.test.ts` | stored prefix |
| K1.4 | 2FA sign-in in browser | `web/e2e/sign-in-2fa.spec.ts` | `routes/sign-in.tsx`, axe |
| K1.5 | Passkey | `web/e2e/passkey.spec.ts` | CDP virtual authenticator |
| K1.6 | Social login | `api/test/auth-oidc.test.ts` | mock OIDC, tampered state |
| K2.1 | Private routes need session | `api/test/default-deny.test.ts` | every op without `x-public`; plus live router list |
| K2.2 | events needs internal token | `events/test/internal-token.test.ts` | none, wrong, cookie |
| K3.1 | SSRF refused | `events/test/ssrf.test.ts` | 16 URLs at register and send, canary |
| K3.2 | DNS rebinding | `events/test/ssrf-rebinding.test.ts` | injected `resolve` |
| K3.3 | Two relays | `events/test/two-relays.test.ts` | 2 worker processes, 200 |
| K3.4 | user.created | XP `user-created.test.ts` | sign-up, rows, relay, fan-out, signed delivery to a system endpoint; core only |
| K3.5 | Signed test delivery | XP `webhook-test.test.ts` | call through api `/v1/webhook-endpoints/{id}/test`; official verify, one changed byte |
| K3.6 | Receiver down then up | `events/test/retry.test.ts` | shortened delays; `next()` unit test |
| K3.7 | 410 disables | `events/test/retry.test.ts` | dead after 1, `disabledAt` |
| K4.1 | OAuth token checks | XP `mcp-oauth.test.ts` | live api and mcp; PRM header, `invalid_target` |
| K4.2 | Refresh reuse | `api/test/oauth-refresh.test.ts` | interval 0 |
| K4.3 | Token expiry | XP `mcp-token-expiry.test.ts` | `accessTokenExpiresIn: 60`, refresh |
| K4.4 | DCR off | `api/test/oauth-dcr.test.ts` | 403 `access_denied` |
| K5.1 | Spec drift | `api/test/spec-check.test.ts` | `openapi/check.ts` on a renamed field, prints pointer |
| K5.2 | Specs clean and complete | `api/test/spec-lint.test.ts` | Spectral on both; Fastify `onRoute` list; no `/internal` |
| K5.3 | Webhooks documented | XP `spec-webhooks.test.ts` | ajv on the `webhook.test` body a receiver actually got |
| K5.4 | Docs page | `web/e2e/docs.spec.ts` | Scalar route groups |
| K6.1 | Clean start | `scripts/test/compose-up.test.ts` | fresh copy, all healthy, sign-in |
| K6.2 | Redis restart | `scripts/test/redis-restart.test.ts` | `/health`, scheduler resumes |
| K6.3 | No secret | `scripts/secret-scan` run as test | gitleaks, 0 findings |
| K7.1 | Builds with no examples | `scripts/test/examples-remove.test.ts` | fixture below |
| K7.2 | Core never imports | `scripts/test/lint-boundary.test.ts` | lint clean, and a planted bad import fails |
| K7.3 | Specs shrink | `scripts/test/examples-remove.test.ts` | probe path, webhook, message and tool gone; tools = `whoami` |

Core tests beyond SPEC, because core must cover its own outbox: `api/test/outbox.test.ts` (rollback on a failing raise, repeat `eventKey`, unregistered def), `api/test/outbox-relay.test.ts` (kill between add and mark; 2 processes on one file), `api/test/sqlite-guard.test.ts` (the P2 cases), `api/test/triggers.test.ts` (trigger exists for every `trigger` def; a real row parses). Test databases come from `migrate deploy`.

## Removal contract and proof

`examples:remove` checks the registries, deletes folders named `examples`, writes blank registries, builds and runs `spec:generate` (so `pnpm test` passes straight after), and prints the migration recipe. Today core has nothing to remove, so the proof injects `scripts/fixtures/probe` into a temp copy. The test first builds with the fixture and asserts that the probe route, webhook, live message and MCP tool exist. Without that positive check a broken seam would pass. It then removes, applies the migration recipe, and runs build, typecheck, lint, test, spec generation and compose. The full SPEC scenario reruns when E1 lands.

Principles that shaped choices: model-the-domain (one `EventDef` record with `source` and `audience`), type-system-discipline (`Tx`, `'app'`-only `raise`), boundary-discipline (events treats types as opaque), make-operations-idempotent (lease-conditional settle), laziness-protocol (no hook layer between E1 and E5, plain undici in the sender).
