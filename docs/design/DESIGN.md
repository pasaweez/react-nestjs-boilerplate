# react-nestjs-boilerplate architecture (Step 3)

Written 2026-12-20. Status: proposed. Library picks are the owner's (`docs/research/decisions.md`); the design calls that join them are new and wait for the owner. Each design call says "Design call, not measured" and why. Decision records: `docs/adr/` (index in `docs/adr/README.md`).

Domain-agnostic since 2026-12-20 (ADR-0040). Examples spec: `docs/spec/SPEC.md`. Service roles under the owner's pick C2 option B: ADR-0041 and ADR-0042 (both proposed).

How to read the citations: `report.md 3.2` means section 3.2 of `docs/research/report.md`. `sources/x.md` means `docs/research/sources/x.md`.

> Status 2026-12-24: this is the full design. These parts are not in the code: a second api process (so no Socket.IO adapter), and the triage inbox, inbound webhooks and `tracker-stub` (E6). See `spikes/example-need/README.md`.

## 1. What changed since the inputs were written

- `structure-trees.md` (2026-12-19) puts one `packages/db` with a SQLite and a Mongo adapter per entity. The owner later chose one database per service (decisions.md, Scope). So each service now keeps its own Prisma schema and repositories inside its app. There is no shared `packages/db`.
- `structure-trees.md` says to edit `packages/contracts/spec/openapi.yaml` by hand. The owner chose code-first `@nestjs/swagger` with a drift check (decisions.md, API docs). So the spec is generated from the api code and committed; nobody edits it.
- `quality-goals.md` still has the old Quake Watch and "switch DB by config" goals. F1, M4 and S2 no longer match the owner's picks (section 13 lists the rewrites). Capability 10 now reads "database per service, SQLite and MongoDB both shown", not "switch".
- The weather demo was removed on 2026-12-20. Feature examples now live under `examples/` folders in the apps (ADR-0040). The `alerts` service is renamed `events`, and tasks live in api on SQLite (owner pick C2, option B).

## 2. System context (C4 level 1)

```mermaid
C4Context
  title react-nestjs-boilerplate: system context
  Person(user, "User", "Signs in, manages tasks and settings")
  Person(agent, "AI agent user", "Calls MCP tools from an MCP client")
  System(app, "react-nestjs-boilerplate", "Web app, public and private REST API, live push, webhooks, MCP server")
  System_Ext(holidays, "OpenHolidays API", "Keyless public holiday API (example E2), data under ODbL-1.0")
  System_Ext(oidc, "OIDC provider", "Social login (Google, GitHub or any OIDC)")
  System_Ext(cust, "Customer webhook endpoint", "Receives signed webhooks")
  System_Ext(tracker, "Issue tracker (stub, example E6)", "Sends signed inbound webhooks (tracker-stub in the examples compose file)")
  Rel(user, app, "Uses", "HTTPS, WebSocket")
  Rel(agent, app, "Calls tools", "MCP Streamable HTTP, OAuth or API key")
  Rel(app, holidays, "Fetches public holidays", "HTTPS")
  Rel(app, oidc, "Signs users in", "OIDC")
  Rel(app, cust, "Sends webhooks", "HTTPS, Standard Webhooks")
  Rel(tracker, app, "Sends issues", "HTTPS, Standard Webhooks")
```

- External API terms: OpenHolidays API data is ODbL-1.0, which allows commercial use with a notice; the UI shows the ODbL 4.3 notice next to the data (SPEC.md section 6). Nager.Date was rejected: "The Web API can be used for private or non-profit projects. For commercial purposes we require active sponsorship." (SPEC.md section 6.1).

## 3. Containers (C4 level 2)

```mermaid
C4Container
  title react-nestjs-boilerplate: containers
  Person(user, "User")
  Person(agent, "AI agent user")
  System_Boundary(zs, "react-nestjs-boilerplate") {
    Container(web, "web", "React SPA, Vite, TanStack Router and Query", "Pages, forms, live view")
    Container(api, "api", "NestJS 12, Fastify, Prisma 7", "Auth server, public and private REST, Socket.IO, inbound webhooks, event outbox and relay, api jobs; example: tasks")
    Container(events, "events", "NestJS 12, Fastify, Prisma 6", "Webhook endpoints, deliveries with attempt logs. Internal HTTP only")
    Container(worker, "worker", "Same image as events, worker entry", "fan-out-event consumer, delivery relay")
    Container(mcp, "mcp", "Official MCP TS SDK", "Core tool whoami; example tools list_tasks, create_task, complete_task")
    ContainerDb(sqlite, "SQLite file", "Volume owned by api", "Users, sessions, API keys, processed webhook ids, event outbox; examples: tasks, triage items")
    ContainerDb(mongo, "MongoDB", "Single-node replica set", "Webhook endpoints, deliveries, attempt logs")
    ContainerDb(redis, "Redis 7+", "Private network only", "BullMQ")
    Container(stub, "tracker-stub", "Node script, examples/compose.examples.yaml only", "Signs and sends example inbound webhooks")
  }
  System_Ext(holidays, "OpenHolidays API")
  System_Ext(oidc, "OIDC provider")
  System_Ext(cust, "Customer webhook endpoint")
  Rel(user, web, "Uses", "HTTPS")
  Rel(web, api, "REST and Socket.IO", "HTTPS, WSS, session cookie")
  Rel(agent, mcp, "MCP", "Streamable HTTP")
  Rel(mcp, api, "Verifies API keys, forwards task calls", "internal HTTP")
  Rel(api, events, "Forwards webhook endpoint calls", "internal HTTP")
  Rel(api, sqlite, "Reads and writes", "Prisma 7")
  Rel(events, mongo, "Reads and writes", "Prisma 6")
  Rel(worker, mongo, "Deliveries, claim", "Prisma 6")
  Rel(api, redis, "Cache, queues, adapter")
  Rel(worker, redis, "fan-out-event jobs, schedulers")
  Rel(api, holidays, "Fetches holidays on cache miss", "HTTPS")
  Rel(api, oidc, "Social login", "OIDC")
  Rel(worker, cust, "Delivers webhooks", "HTTPS")
  Rel(stub, api, "Signed issue.created deliveries", "HTTPS")
  UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
```

One line per container, with its evidence:
- web: React SPA, TanStack Router file routes and TanStack Query (decisions.md, Frontend); shadcn/ui + Tailwind (plan.md section 13).
- api: NestJS + Fastify (decisions.md, Backend); Prisma 7 on SQLite (decisions.md, Data layer); Better Auth with argon2id (decisions.md); Socket.IO, one process (ADR-0010). Under ADR-0041 (proposed) api also holds the tasks example, the event outbox and the jobs that read tasks; they run in the api process. Design call, not measured.
- events: the MongoDB service the owner asked for ("2 services in the boilerplate to show both", decisions.md Data layer), renamed from `alerts` on 2026-12-20. Role (ADR-0041, proposed): webhook endpoints, deliveries and their attempt logs, all core, so MongoDB keeps a real role after the examples are removed; the Mongo claim is the tested case (outbox-mongo.md 3.1 to 3.4). Design call, not measured.
- worker: a second entry point of the events app, not its own service (ADR-0026). It consumes `fan-out-event` and runs the delivery relay. Design call, not measured.
- mcp: separate server on the official TS SDK (decisions.md, MCP; mcp-apidocs.md 3.1: Inspector 5/5 on stdio and HTTP).
- SQLite file: owned by api only. No other container opens it. Multi-container access to one SQLite file was never tested (security.md 3.3 used processes on one host); user writes from 2 api processes through Prisma 7 are also untested (SPEC.md section 7.4).
- MongoDB: must be a replica set; standalone mongod failed every Prisma 6 write with `P2031` in 5 of 5 runs (outbox-mongo.md 3.2).
- Redis: one ioredis client type for BullMQ, cache and Socket.IO (decisions.md, Redis client). Redis is trusted infrastructure: "The Redis adapter assumes that Redis is part of the trusted internal infrastructure." (sources/websocket.md). Keep it off public networks.
- tracker-stub: a sender of signed `issue.created` deliveries for example E6. It runs only with `examples/compose.examples.yaml`.

## 4. Components of api (C4 level 3)

```mermaid
C4Component
  title api container: components
  Container_Boundary(apib, "api") {
    Component(guard, "SessionGuard + @Public()", "Global Nest guard", "Default deny; skips the session lookup on public routes")
    Component(authm, "auth module", "Better Auth", "Sessions, 2FA, passkeys, OIDC, mcp() OAuth provider, API keys")
    Component(holidaysc, "holidays (example)", "Controller under /v1/public", "Public holidays, throttled, cached")
    Component(tasks, "tasks (example)", "Controller, service, repository", "Tasks of a user; reminders; task.completed producer")
    Component(triage, "triage (example)", "Controllers, repository", "Triage items from tracker webhooks")
    Component(outbox, "event outbox", "Repository + relay job", "Claims OutboxEvent rows, adds fan-out-event jobs")
    Component(gw, "events-gateway module", "Controller + http-client", "Forwards webhook endpoint calls to events")
    Component(live, "live module", "Socket.IO gateway", "Checks the session, sends to user rooms")
    Component(inbound, "webhooks-in module", "Verify + dedup helper", "Verifies Standard Webhooks, dedups on webhook-id")
    Component(internal, "internal module", "Controllers under /internal", "API-key verify (core) and task calls for mcp (example)")
    Component(httpc, "holidays service (example)", "@nestjs/http-client", "Timeout, retries, single-flight cache in memory")
    Component(prisma, "PrismaService", "Prisma 7 client", "Only the *.prisma-repository.ts files use it")
    Component(filter, "Exception filter", "Nest filter", "Maps domain and upstream errors to HTTP")
  }
  ContainerDb(sqlite, "SQLite file")
  ContainerDb(redis, "Redis")
  Container(events, "events")
  Rel(holidaysc, httpc, "Reads")
  Rel(internal, authm, "verifyApiKey")
  Rel(internal, tasks, "Task calls")
  Rel(guard, authm, "getSession")
  Rel(tasks, prisma, "via TasksRepository and OutboxRepository")
  Rel(triage, inbound, "Verify and dedup")
  Rel(inbound, prisma, "via ProcessedWebhookRepository")
  Rel(outbox, prisma, "Claim")
  Rel(outbox, redis, "fan-out-event jobs")
  Rel(authm, prisma, "Prisma adapter")
  Rel(prisma, sqlite, "SQL")
  Rel(httpc, redis, "Cache")
  Rel(live, redis, "Queue and adapter")
  Rel(gw, events, "internal HTTP")
  UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
```

The events app has the same shape with Prisma 6 and core modules only: `endpoints` and `deliveries`, each with a repository interface; the worker entry adds `jobs/fan-out-event` and `jobs/relay-deliveries`. api's jobs are `relay-outbox-events` (core), and `remind-due-tasks` (example).

Render check: all three diagrams rendered with `@mermaid-js/mermaid-cli` (section 15).

## 5. Capability to component

| # | Capability | Example or core | Container and component |
|---|---|---|---|
| 1 | Auth and private REST | K1, E1, E6, E7 | api `auth`, `SessionGuard`; api `examples/tasks`, `examples/triage` |
| 2 | Public, private and internal REST with default deny | K2, E2 | api `SessionGuard` + `@Public()`; api `internal`; events internal token guard |
| 3 | zod + OpenAPI + Scalar + orval hooks | E1, K5 | api `openapi.json`, Scalar route; web `src/api/gen/` |
| 4 | Job schedulers | E3 | api `examples/tasks/task-reminders.ts`, BullMQ job schedulers |
| 5 | BullMQ queue | K3 | api to events `fan-out-event` |
| 6 | Outbound HTTP client with timeout and retry | E2 | api `examples/holidays/holidays.service.ts` |
| 7 | Socket.IO live push | E4 | api `src/live/live.gateway.ts`; web `examples/tasks/use-task-events.ts` |
| 8 | Standard Webhooks out and in | K3, E3, E5, E6 | api event outbox + relay; events `deliveries` + worker `relay-deliveries`; api `webhooks-in` |
| 9 | MCP server with OAuth and API keys | K4, E7 | mcp, api `internal`, api `mcp()` OAuth provider |
| 10 | SQLite and MongoDB, one database per service | K1, K3, E1, E5, E6 | api `*.prisma-repository.ts` (Prisma 7); events (Prisma 6) |
| 11 | Rate limit on the public API | E2 | `@nestjs/throttler`, counts in memory |
| 12 | SSRF control on webhook URLs | K3 | events `endpoints` (registration) and worker (send) |
| 13 | In-process cache with single-flight | E2 | api `examples/holidays/holidays.service.ts` |
| 14 | CI, compose, agent files | K6 | `.github/workflows/ci.yml`, `compose.yaml`, root and per-app agent files |
| 15 | Example removal | K7 | Steps in `README.md`, `src/examples.ts` per app, Oxlint import rule |

Not built (`spikes/example-need/README.md`): the inbound half of 8. Weakest evidence: 15 (run once by hand). Mapping source: SPEC.md section 5.

## 6. Main flows

- Reminder scan (SPEC E3): the job scheduler `remind-due-tasks` fires every 60 s in the api process (30 of 30 ticks with 2 instances, queue-scheduler.md 3.5). One transaction marks the tasks due soon (`remindedDueAt`) and appends their `task.reminder` events to the outbox.
- Task completed (SPEC E5): one Prisma 7 `$transaction` on SQLite writes the task update and one `OutboxEvent` row. The api relay claims the row and adds a `fan-out-event` job (job id = event id); the events worker writes one delivery per subscribed endpoint, unique on (`eventKey`, `endpointId`). ADR-0042, proposed. The SQLite claim statement gave 0 duplicates in 10 of 10 runs on `node:sqlite` (outbox-mongo.md 3.3); the Prisma 7 path and the hand-off are not tested (SPEC.md section 7.4).
- Live push (SPEC E4): after the commit, `LiveGateway.send` checks the session of each open socket of the user again and emits a small signal, `task.changed` or `task.reminder`. The page then loads the list over HTTP. One api process: no queue and no adapter (ADR-0010, ADR-0032, both amended).
- Outbound webhook: `relay-deliveries` claims one delivery with `updateMany` on `status` and `lockedUntil`, signs with `standardwebhooks`, posts, appends to the attempt log, marks delivered (0 duplicate sends in 20 of 20 runs with 2 workers, outbox-mongo.md 3.3).
- Inbound webhook: api verifies the signature on the raw body, then in one SQLite transaction inserts `webhook-id` (unique) and the triage item (1 side effect for 3 sequential and 10 concurrent repeats, security.md 3.2).
- Public read: `GET /v1/public/holidays`; a cached year returns at once, also when it is old; on a miss, one upstream call serves 100 concurrent callers (`holidays.test.ts`).
- MCP call: the OAuth access token is a JWT with `aud` = the MCP resource (better-auth.md 3.9). mcp checks it against api's JWKS; this is inferred from better-auth.md 3.5, which tested session JWTs from a separate process, not MCP access tokens. An API key is checked by `POST /internal/api-keys/verify` on api (ADR-0031), not tested.
- MCP discovery: the mcp container serves its own Protected Resource Metadata (`/.well-known/oauth-protected-resource`, RFC 9728) with `authorization_servers` = api. In the spike api served this metadata through `auth.handler` and `requireMcpAuth` ran in the same process (better-auth.md 3.9), so the split across containers is a design call, not measured. The other option is one public origin with a reverse proxy that sends `/mcp` to mcp and `/.well-known/*` to api.

## 7. Folder tree

pnpm workspace with `apps/` and `packages/` (Turborepo: "We recommend starting with splitting your packages into apps/ for applications and services and packages/ for everything else", structure.md 3.1). Inside each Nest app, one folder per feature module (decisions.md, folders; trials.md: 6/6 success for the Nest layout).

```
react-nestjs-boilerplate/
  AGENTS.md                      root rules: commands, placement rules, gotchas
  CLAUDE.md                      "@AGENTS.md"
  package.json                   private root; scripts call turbo
  pnpm-workspace.yaml            apps/*, packages/*, scripts/test/cross
  turbo.json                     generate, build, test, typecheck, test:e2e, spec:check, spec:generate
  tsconfig.base.json             shared compiler options (copied into each Docker build)
  .oxlintrc.json                 lint rules, consistent-type-imports off
  .prettierrc                    format settings
  compose.yaml                   web, api, events, worker, mcp, redis, mongo rs, oidc (test login)
  .env.example                   the variables you may set
  .github/workflows/             ci.yml: tests, spec drift, secret scan; release.yml: images to ghcr.io
  docs/design/                   DESIGN.md, quality-goals.md
  docs/adr/                      decision records (MADR 4)
  apps/
    web/                         React SPA
      src/routes/                TanStack Router file routes, one file per route
      src/routes/_authed/examples/  example pages under /examples/...
      src/features/<feature>/    components and hooks of one feature
      src/examples/<example>/    example components and hooks
      src/api/gen/               orval output; generated, never edited
      src/api/mutator.ts         fetch mutator that throws on non-2xx
      e2e/                       Playwright tests
    api/                         Nest + Fastify, SQLite, Prisma 7
      prisma/                    schema/ (multi-file) and migrations/ (Prisma 7)
      prisma/schema/examples/    example models (task)
      prisma.config.ts           Prisma 7 config (datasource URL lives here)
      openapi.json               generated spec, committed; CI fails on drift
      asyncapi.yaml              Socket.IO events; generated from the socket event catalog
      src/main.ts                bootstrap only
      src/app.ts                 AppModule: registers every core controller and provider
      src/config.ts              the only core reader of process.env
      src/auth/                  Better Auth instance and its Nest routes, session guard, @Public()
      src/db/                    the SQLite client
      src/live/                  LiveGateway: Socket.IO events to one user
      src/jobs/                  JobDef and the runner of timed jobs
      src/<feature>/             controller, service, repository, prisma-repository, tests
      src/outbox/                event outbox repository and relay-outbox-events job (core)
      src/examples/<example>/    tasks/, holidays/
      src/examples.ts            the only core file that imports from examples/
      src/generated/             Prisma 7 client; generated, gitignored
    events/                      Nest + Fastify, MongoDB replica set, Prisma 6
      prisma/schema.prisma       Prisma 6 Mongo schema (db push; no Prisma Migrate on Mongo)
      src/main.ts                internal HTTP entry
      src/worker.ts              worker entry; starts every job in src/jobs/
      src/config.ts              the only reader of process.env
      src/<feature>/             endpoints/ (module, controller, service, repositories), deliveries/ (repositories, attempt, fan-out)
      src/jobs/<job>/            fan-out-event/, relay-deliveries/, delete-old-deliveries/
      src/generated/             Prisma 6 client; generated, gitignored
    mcp/                         MCP server, official TS SDK
      src/main.ts                Streamable HTTP entry
      src/tools.ts               ToolDef and the core tool (whoami)
      src/examples/<example>/    example tools (tasks/task-tools.ts)
      src/examples.ts            the only core file that imports from examples/
  packages/
    schemas/                     zod schemas and inferred types shared by web, api, events, mcp; no Nest imports
      src/examples/              example schemas
    nest-common/                 internal token guard, webhook sender with the SSRF control
  scripts/test/cross/            tests over several apps, with Docker
```

### Where new code goes

1. New REST endpoint: add the route to `<feature>.controller.ts` and the logic to `<feature>.service.ts` in `apps/<app>/src/<feature>/`; put the request and response zod schemas in `packages/schemas/src/` and export a new file from `index.ts` (an example: from `examples.ts`). In api, run `pnpm spec:generate` at the root (it builds first) and commit `openapi.json`.
2. New feature: create `apps/<app>/src/<feature>/` with controller, service, repository and tests. Core api features have no module file: list the controller and providers in `src/app.ts`. An example, and a feature in events, has a `<feature>.module.ts`.
3. New table or collection: api: add the model to `prisma/schema/core.prisma`. When a row belongs to one user, add a relation to `User` with `onDelete: Cascade`, as `auth.prisma` does (`OutboxEvent` has none: it is a delivery record); an example keeps only `ownerId`, because core must not name an example. Then make a migration with `pnpm --filter @repo/api exec prisma migrate dev --name <name>`, then `pnpm --filter @repo/api generate`. events: add it to `prisma/schema.prisma`; there are no migrations; run `pnpm --filter @repo/events db:push`, then `pnpm --filter @repo/events generate`. In both, add `<feature>.repository.ts` (interface and token) and `<feature>.prisma-repository.ts` (Prisma code). `AGENTS.md` lists the two other places that may import Prisma.
4. New job. Timed, in api: a `JobDef` (name, interval, `run`) in the feature folder, added to the job list: `src/main.ts` for core, `src/examples.ts` for an example. A core job that needs a setting is a function that takes the value and returns the `JobDef`; `main.ts` calls it with the config. Queue job in events: the payload schema in `packages/schemas/src/jobs.ts`, the processor in `apps/events/src/jobs/<job>/`, registered in `start-worker.ts`. A job that reads api data runs in api (ADR-0041).
5. New external API: add a service in the feature folder with its own `HttpClient`: set `timeout` and `retry.attempts` (example: `examples/holidays/holidays.service.ts`).
6. New MCP tool: a `ToolDef` in `apps/mcp/src/tools.ts` (core) or `apps/mcp/src/examples/<example>/`, with a zod input schema (in `packages/schemas` when api uses it too); it calls api `/internal/*` only.
7. New page: `apps/web/src/routes/_authed/<path>.tsx` for a signed-in page with the normal layout, else `routes/<path>.tsx`; the link goes in `src/features/layout/layout.tsx` (an example: in `src/examples.ts`); feature parts in `src/features/<feature>/`; data through orval hooks from `src/api/gen/`. A failed call throws an `Error` (`src/api/mutator.ts`), also where the generated error type names a response body.
8. New env variable: add it to `.env.example`, to that service in `compose.yaml` (without it the container never gets the value), and to that app's `src/config.ts`. An example reads its own in `src/examples/<example>/*.config.ts`. `AGENTS.md` lists the other exceptions. A variable for the web page is read at build time: it goes in `build.args` in `compose.yaml` and in an `ARG` in the `Dockerfile`.
9. Tests: unit tests beside the file as `<name>.test.ts`; tests over several apps in `scripts/test/cross/`; browser tests in `apps/web/e2e/`.
10. Shared code: put it in a package only when a second app needs it (Nx: "Promote a library into shared when a second domain needs it", structure.md 3.2).
11. Example code goes only under an `examples/` folder and is registered only in `src/examples.ts`. Core code never imports from `examples/` (ADR-0040).

Evidence: rules 1 to 4, 8 and 9 follow the placement rules the agents kept in 18 of 18 runs with 0 wrong-place edits (trials.md 3). That trial used small skeletons. On this repo, 9 of 9 runs of three tasks passed with 0 wrong-place edits (`spikes/agent-trial/`, 2026-12-24). They used parts of rules 1, 3, 4, 6, 8, 9 and 11. Then 6 of 6 runs built a new core feature with rules 1 to 4 and 7 to 9, 3 of them with the corrected wording. The parts about `core.prisma`, the relation to `User`, a job with a setting, `_authed/`, the link and failed calls were added after those runs and are not measured. Rules 5 and 10 are design calls.

## 8. Prisma 6 and 7 side by side

- What the evidence says: when one app loaded both majors, the Prisma 6 generated client imported `@prisma/client/runtime/library`, which resolved to Prisma 7, so a `postbuild.sh` copied `@prisma/client@6` next to the generated folder (better-auth.md 2 and 3.12; `spikes/better-auth/app/scripts/postbuild.sh`, 9 lines).
- Proposal: one Prisma major per workspace package. `apps/api` depends on `prisma@7` and `@prisma/client@7`; `apps/events` on `prisma@6` and `@prisma/client@6`. No process loads both. Node resolves `@prisma/client` from the nearest `node_modules`, which pnpm fills per package.
- Design call, not measured. No spike built two packages with one major each. Confirmation in CI: each built image starts, imports its own client and runs one query; `pnpm why @prisma/client` shows exactly one major per app. If that fails, fall back to the measured `postbuild.sh` copy step.
- Better Auth stays in api only, on the Prisma 7 adapter (37/37 core checks on SQLite with Prisma 7, better-auth.md 3.1), so events never needs Better Auth tables.
- Upgrade path: move both apps to Prisma 8 when it is stable. Not now: Prisma 8 rc.29 has no Mongo transaction API and 110 breaking-change entries between rc.21 and rc.29 (prisma8.md 3.1, 3.5).

## 9. Repository-interface pattern

The owner chose Prisma and accepted that a database switch rewrites the data layer (decisions.md, Data layer; repository-pattern.md). The goal is narrow: keep Prisma out of controllers and services, so a switch touches one folder per module.

Pattern, per module:
- `<feature>.repository.ts`: a TypeScript interface with methods named for the use case, plus a `Symbol` token.
- `<feature>.prisma-repository.ts`: the only file that touches the Prisma client.
- `<feature>.module.ts`, or `app.ts` for core: binds the token to the class.
- The service injects the token with an explicit `@Inject(TOKEN)`.

Example: `tasks.repository.ts`, `tasks.prisma-repository.ts`, `tasks.module.ts` and `tasks.service.ts` in `apps/api/src/examples/tasks/`.

Why this shape:
- The interface and DI are the same whatever the data layer is: "The interface and dependency injection are the same in every option, so services stay the same whichever data layer is chosen." (repository-pattern.md, Reading).
- A missing method fails to compile: "adding `alerts` to `Repos` made every adapter that lacked it fail to compile" (data-layer.md 3.3).
- No generic base repository. With one database per service, each interface has exactly one implementation, so a base class has nothing to share. No report measured one. Design call, not measured. The one per-database difference is Mongo-only: write-conflict retry (next point).
- Explicit `@Inject`: the trial needed an AGENTS.md rule "`@Inject(Token)` on each constructor parameter" because Vitest's transform did not emit decorator metadata (trials.md 5). vite-plus.md 3.2 later found DI works under Vitest 5 without SWC. Explicit tokens work in both cases.
- Interfaces return the zod-inferred types from `@repo/schemas`, not Prisma types. When a Prisma row differs from the schema type (for example Mongo `ObjectId`), the Prisma repository maps it. Design call, not measured: this keeps Prisma types out of services.
- Mongo repositories retry a transaction on `P2034`. Two concurrent Mongo transactions on the same unique key often failed with `P2034` before `P2002`; without a retry the receiver would answer 500 (outbox-mongo.md 3.1, 8 to 19 retries per run).
- Cost: the measured Prisma path took 49 hand-written lines to add one entity on 3 databases (data-layer.md 3.3). With one database per service, it is one schema model plus one repository file.
- Enforcement: none by a tool. Oxlint checks only imports from `examples/`; a reviewer checks the Prisma rule.

## 10. Public, private and internal API

| Surface | Path | Who calls | Auth | Other controls |
|---|---|---|---|---|
| Public REST | `/v1/public/*` | anyone | none (`@Public()`) | GET only, throttled per client IP, served from cache |
| Private REST | `/v1/*` | web, other clients | Better Auth session cookie or bearer | zod pipe, ownership check in the service |
| Auth | `/api/auth/*`, `/.well-known/*` | browser, MCP clients | Better Auth | trusted origins, built-in rate limit |
| Socket.IO | `/socket.io/` | web | session cookie at handshake | room `user:<id>` only |
| Inbound webhooks | `/webhooks/<sender>` | issue tracker (example) | Standard Webhooks signature | raw body, 300 s tolerance, dedup |
| Internal | `/internal/*` on api, all of events | mcp, api | network isolation plus a shared internal token | not published in the public spec |

- Mechanism: one global `SessionGuard`, default deny. A route is public only with `@Public()`. The guard reads that metadata first and calls `auth.api.getSession` only when it is absent. `@thallesp/nestjs-better-auth` calls `getSession` before it checks `@AllowAnonymous()`, so its public routes still pay the lookup (better-auth.md 3.12); the in-house guard avoids that, and it removes the 83%-one-author dependency (better-auth.md 4).
- The guard also needs the two Fastify fixes the spike found: pass the trusted client IP to Better Auth (otherwise "all clients share one bucket per path") and, for Socket.IO bearer tokens, copy `auth.token` into the handshake headers (better-auth.md 3.2, 3.4).
- Two OpenAPI documents: `openapi.json` covers public and private routes and the `webhooks` block (real payloads validate against it in `scripts/test/cross/`); `/internal/*` is excluded with Nest's document `include` option. Design call, not measured.
- Check for S1: an e2e test lists every operation in `openapi.json` without `@Public()` and expects 401 with no body data (quality-goals.md S1).
- Cookies: same-site deployment (for example `app.` and `api.` on one domain) keeps the Lax default. A cross-site SPA dropped the Lax cookie (401) and needs `SameSite=None; Secure` (better-auth.md 3.3). Compose serves web and api on `localhost` with different ports, which is same-site (measured 200).

## 11. Threat check

STRIDE letters: S spoofing, T tampering, R repudiation, I information disclosure, D denial of service, E elevation of privilege. "Not tested" means no spike ran it.

### Public REST API

| STRIDE | Threat | Control | Evidence | Residual risk |
|---|---|---|---|---|
| D | One client floods `/v1/public/*` | `@nestjs/throttler`, 429 with `Retry-After` | framework.md 3.1 and 5: Nest + Fastify with `@nestjs/throttler` 6.8.0 passed "20 per 10 s then 429 with Retry-After" (single instance) | Counters are per api process (ADR-0036). Behind a proxy, `TRUST_PROXY` must name it, or all clients share one count |
| D | Cache stampede on a cold key | single-flight + cache in memory | 1 upstream call for 100 callers (`holidays.test.ts`); without it 37 to 101 calls (resilience.md 3.6) | Single-flight is per process; N api instances can make N calls |
| T | Bad query values (out-of-range values, unknown keys) | zod via Standard Schema pipe | 26/26 wrong payloads rejected with the right path (validation-nest.md 5) | Cross-field rules are not in OpenAPI (validation-nest.md 6) |
| I | Private data on a public route | Default-deny guard, `@Public()` opt-in, S1 e2e test | better-auth.md 3.2: private route 401 with no data; S1 test is proposed | A developer marks a private route public; review and the S1 test catch only routes in the spec |
| S, T | SSRF through the holiday call | Base URL fixed in `holidays.config.ts`; user input is only a zod-bounded year | Design call, not measured | `@nestjs/http-client` redirect handling not tested (http-client.md Limits); a "redirect origin bypass" issue was fixed in 0.0.x (http-client.md repo health) |
| D | Upstream slow or down | timeout 2 s per attempt, 3 attempts, then no call for 30 s | `holidays.test.ts` | Worst case about 7 s for the first call with no cached list |
| R | No record of who called | Request log with client IP | Not tested | Low for public read-only data |

### Private API, auth and Socket.IO

| STRIDE | Threat | Control | Evidence | Residual risk |
|---|---|---|---|---|
| S | Password guessing | Better Auth limiter: sign-in 3 per 10 s | 4th wrong sign-in got 429 (better-auth.md 3.2) | Per IP and path, no account lockout; multi-instance limiter storage not examined |
| S | Stolen hash cracking | argon2id m=19456, t=2, p=1 | stored `$argon2id$v=19$m=19456,t=2,p=1$...` (better-auth.md 3.2); 42 ms per hash (security.md 3.6) | About 19 MiB per hash under login bursts (security.md 3.6, inferred) |
| S | CSRF on cookie routes | trusted origins check; SameSite Lax | evil Origin got 403 `INVALID_ORIGIN` (better-auth.md 3.2) | The origin check covers Better Auth routes; our own POST routes rely on SameSite Lax. Not tested |
| S | TOTP code replay | 2FA plugin | Same code in the same 30 s window was accepted (better-auth.md 3.6) | Open; needs a used-code check or acceptance |
| E | Revoked session still works | Cookie cache off by default | Sign-out replay 401 at once; with cache on, 200 after 5 s, up to 300 s (better-auth.md 3.2) | Keep the cache off or accept up to its max age |
| S | Socket without a session | `io.use` check at handshake | 9 bad cases rejected (better-auth.md 3.4) | A socket stays open after its session ends, until the next event for that user: the check runs again before each event, so it gets no data |

### MCP server

| STRIDE | Threat | Control | Evidence | Residual risk |
|---|---|---|---|---|
| S | Token for another resource | `mcp()` resource binding, `aud` check | `http://evil.test/mcp` got `invalid_target`; opaque token 401 (better-auth.md 3.9) | None found in the spike |
| E | Token still valid after sign-out | short token life | JWT access token worked after sign-out until `exp`, 1 h default (better-auth.md 3.9) | Up to the token life; shorten it or add a denylist (not built) |
| S | Refresh token replay | `refreshTokenReuseInterval: 0` | Default 30 s window returned the same new token on reuse (better-auth.md 3.9) | Set to 0; not retested |
| S | Anyone registers a client | DCR allowed for MCP clients | Docs warn unauthenticated registration lets anyone register (better-auth.md 3.9) | Open; CIMD is the spec's SHOULD and was not testable on localhost |
| S | DNS rebinding | Mount an Origin and Host check in front of the SDK handler | Spec: "Servers MUST validate the Origin header"; TS SDK "validates no Host header, no Origin header, and no token" (sources/mcp-apidocs.md) | Not tested in any SDK (mcp-apidocs.md 6) |
| S | Stolen API key | hashed storage, expiry, revoke, per-key limit | 43-char hash stored; revoked, disabled, expired keys 401; limit after 10 calls (better-auth.md 3.9) | Verify is server-only; the `/internal/api-keys/verify` route is not tested |
| T | Bad tool input | zod input schema in the SDK | `lat=200` rejected by the SDK (mcp-apidocs.md 3.2) | None found |

### Webhooks

| STRIDE | Threat | Control | Evidence | Residual risk |
|---|---|---|---|---|
| S, T | Forged or changed inbound webhook | `standardwebhooks` verify on raw body | bad signature, wrong secret, tampered body: 401 in all 4 variants; 16/16 cross-language pairs (security.md 3.2) | Raw body with Better Auth's `bodyParser: false` setup (better-auth.md 3.12) is not tested together |
| T | Replay of an old webhook | 300 s timestamp tolerance (fixed in the lib) | now-301 s rejected, now-295 s accepted (security.md 3.2) | Tolerance cannot be changed (security.md 3.1) |
| T | Same webhook twice | unique `webhook-id` + side effect in one transaction | SQLite: 1 side effect for 10 concurrent; Mongo: 1 side effect, retry on `P2034` (outbox-mongo.md 3.1) | None found |
| S | Secret rotation breaks delivery | sign with new and old secrets; verifier tries each | rotation pass in all 4 variants (security.md 3.2) | 3 to 5 lines of our code; not in the library |
| E, I | SSRF through customer webhook URLs | https only; resolve DNS and block loopback, private, link-local and metadata ranges at registration and at each send; no redirects; 15 to 30 s timeout | Spec: "Webhooks implementations are especially vulnerable to SSRF" (sources/security.md); 3xx is failure, not followed (security.md 3.2) | Not tested (security.md 6). DNS rebinding between check and send stays unless the resolved IP is pinned for the request |
| D | Customer endpoint down for days | backoff schedule, 410 disables endpoint | receiver down then up: delivered after 4 attempts; 410 marks dead (security.md 3.2) | Auto-disable after long failure not built (security.md 6) |
| I | Event lost after commit | transactional outbox in api SQLite (ADR-0042) | SQLite crash after commit: delivered once (security.md 3.3); Mongo the same, 5 of 5 (outbox-mongo.md 3.1) | Sends are at least once; receivers must dedup. The Prisma 7 path and the api-to-events hand-off have tests (SPEC.md section 7.4) |
| D | Two relays send the same row | atomic claim with lease (api: SQLite `UPDATE ... RETURNING`; events: Mongo `updateMany`) | 0 duplicates in 30 of 30 runs (10 SQLite on `node:sqlite`, 20 Mongo) vs 143 to 200 naive (outbox-mongo.md 3.3) | A send slower than the lease is sent twice by design. Through Prisma 7, 2 relay processes claimed 200 rows once each (`event-path.test.ts`) |
| E | Example code reaches core | Oxlint import rule, K7 tests | not run before | a new example that edits core files outside `examples/` |

## 12. Decision records

All records are in `docs/adr/`, MADR 4 format. Count on 2026-12-24 (from the `status` lines of the 42 files): 39 accepted, 3 superseded (0001 by 0040, 0025 by 0041, 0033 by 0042). Index: `docs/adr/README.md`.

## 13. Open questions for the owner

Each item has my recommendation and its basis.

1. Reopened by ADR-0040; see ADR-0041 (proposed) and SPEC.md section 7.4. Was: service split, api on SQLite, alerts on MongoDB, worker as the alerts worker entry (ADR-0025, ADR-0026). Recommended then: it shows both databases as asked, puts the only outbox on the tested Mongo path, and no container opens another's database.
2. Repository pattern (ADR-0027). Recommend the interface + token + one Prisma file per module, no base class: same DI in every option (repository-pattern.md), compile-time check of missing methods (data-layer.md 3.3).
3. Folder tree and placement rules (ADR-0028). Recommend section 7: 18 of 18 trial runs kept such rules (trials.md 3).
4. Prisma 6 and 7 as one major per package (ADR-0029). Recommend it, with the CI image check; fallback is the measured copy step (better-auth.md 3.12). Not measured.
5. API boundary and the in-house guard (ADR-0030). Recommend default deny with `@Public()`: removes the lookup cost on public routes and the 83% single-author dependency (better-auth.md 3.12, 4).
6. How mcp and events learn who the user is (ADR-0031). `mcp()` needs `/token` disabled, so other services cannot fetch session JWTs from the same instance (better-auth.md 3.9). Options: (a) api is the only gateway; mcp and events get the user id from api over the internal network with a shared token; (b) a second Better Auth instance for MCP; (c) events calls api's get-session on each request (about 42 ms p50 at 16 connections, better-auth.md 3.11). Recommend (a): fewest moving parts. Not tested. Related: mcp serves its own Protected Resource Metadata and verifies MCP access tokens against api's JWKS; both are untested outside one process (section 6).
7. Live push through a `live-push` BullMQ queue consumed by api (ADR-0032). Not built: one api process sends straight to its sockets.
8. Superseded on 2026-12-20: the outbox moves to api SQLite and events keeps the deliveries (ADR-0042, proposed). Was: outbox only in alerts (Mongo), relay in the worker entry (ADR-0033). Recommended then: the Mongo claim was tested with 2 worker processes (outbox-mongo.md 3.3).
9. Shared zod package with no Nest imports (ADR-0034). Recommend it: a DTO that imports `@nestjs/swagger` cannot be bundled for the browser (validation-nest.md 3.4). Cost 98.7 KB gzip for zod in the SPA; `zod/mini` not tried.
10. SSRF controls for customer webhook URLs (ADR-0035). Recommend the controls in section 11 and a spike before release: the spec calls SSRF out and nothing was tested.
11. Public API limiter: `@nestjs/throttler` (ADR-0036). Nest + Fastify passed the 429 + `Retry-After` test (framework.md 3.1, 5). Counts in memory since 2026-12-24.
12. Reopened by ADR-0040; no rules remain, see ADR-0041 and SPEC.md section 9. Was: rule location, rules carry their own location, places stay in api (ADR-0025, section 6). Recommend it: the worker needs no call to api per rule. The other option moves places into alerts. Not measured.
13. CI images to ghcr.io and docker compose (ADR-0037). Closed 2026-12-24: accepted, see `docs/RELEASING.md`.
14. Agent files: AGENTS.md with a CLAUDE.md that imports it, root and per app (ADR-0038). Recommend it: Claude Code reads AGENTS.md only when no CLAUDE.md exists (structure.md 3.4).
15. Security settings to confirm: cookie cache off; `refreshTokenReuseInterval: 0`; MCP token life shorter than 1 h; DCR on or off; TOTP replay accepted or fixed (ADR-0039). Recommend all four tightened; each is a config line, none retested.
16. Reopened by ADR-0040; see SPEC.md section 9. Was: rewrite quality goals: F1 (DB switch by config) becomes "each service's tests pass on its own database"; M4 becomes "a new entity is one model and one repository file"; S2 (refresh token family) becomes a session revocation test; P1 and P4 move from quakes to weather (`GET /v1/public/districts/{id}` p99 under 50 ms; a reading reaches the browser within one pull interval plus 60 s); C1 drops Go. Recommend these; they follow the owner's picks.
17. P5 image size: unpacked Node images are 252 MB, the stripped alpine runtime 185 MB (api) and 206 MB (mcp) (tooling.md 3.5). Closed 2026-12-24: the goal counts the compressed size (quality-goals.md P5).
18. Build tool for web: Vite (ADR-0023). Recommend confirming it: every frontend spike used Vite, and `vp build` gave byte-identical output (vite-plus.md 3.4). plan.md 13 lists the build tool as open.
19. Items the task brief lists as owner picks but decisions.md does not record: CI to ghcr.io, docker compose, agent files. Closed: ADR-0037 and ADR-0038 are accepted.

## 14. Could not cite

- MADR 4 headings, C4 level names and STRIDE letters are used from memory. No source file in `docs/research/sources/` covers them; no page was fetched for this step.
- Every "Design call, not measured" line above has no spike behind it.
- Mermaid C4 support is marked experimental in the Mermaid docs (from memory, not fetched).

## 15. Render check

- Rendered on 2026-12-20 with `npx -y @mermaid-js/mermaid-cli` 12.2.0 (Node v24.20.0, Playwright's Chromium 1260 through a puppeteer `executablePath`). All 3 diagrams (C4Context, C4Container, C4Component) produced an SVG and a PNG with no parse error.
- Rerendered on 2026-12-20 after the domain-agnostic change, same method: all 3 diagrams produced an SVG (38 KB, 56 KB, 56 KB) with no parse error. PNGs were not regenerated.
- Limit: Mermaid's C4 auto-layout overlaps some relation labels in the container diagram (checked in the PNG). The boxes and arrows are right; the labels are hard to read where lines cross. The one-line list under each diagram carries the same facts.
