# react-nestjs-boilerplate candidate trees for the structure trial

Written 2026-12-19. Inputs for the Step 2 structure trial (M1, M2, M3, M6): an agent runs the same 3 tasks on each tree. Sources and quotes: `docs/research/sources/structure.md`. Analysis: `docs/research/structure.md`.

The trees differ on ONE axis: inside each app and inside `packages/db`, code is grouped by feature (tree A) or by layer (tree B). Everything else is identical, so a result difference comes from that axis only. Where a placement is my inference and not a quoted rule, it is marked (inferred).

## Common to both trees (do not vary)

```
react-nestjs-boilerplate/
  AGENTS.md                 # root agent file: commands, 4 placement rules, gotchas (outline in structure.md)
  CLAUDE.md                 # 2 lines: @AGENTS.md + Claude-only notes (see structure.md, loading rules)
  package.json              # private, scripts call turbo (turbo docs: root package.json)
  pnpm-workspace.yaml       # packages: apps/*, packages/*  (no nesting: turbo does not support it)
  turbo.json                # tasks: build, test, lint, typecheck; affected-only in CI (M6)
  tsconfig.base.json        # shared compiler options
  compose.yaml              # api x2, worker x2, redis, mongo, web, partner stub (F3, F4)
  .env.example              # every variable, one commented section per app; real .env is gitignored
  .github/workflows/        # ci.yaml: affected-only test, spec drift check, secret scan, line-count check (I2)
  docs/                     # research/, design/, adr/ (decision records); not agent context by default
  apps/
    web/                    # React + Vite SPA            (own package.json, Dockerfile, AGENTS.md)
    api/                    # REST + Socket.IO + auth     (own package.json, Dockerfile, AGENTS.md)
    worker/                 # queue consumers + scheduler (own package.json, Dockerfile, AGENTS.md)
    mcp/                    # MCP server                  (own package.json, Dockerfile, AGENTS.md)
  packages/
    contracts/              # the one shared contract (own package.json, AGENTS.md)
      spec/openapi.yaml     #   OpenAPI 3.1: REST + webhooks
      spec/asyncapi.yaml    #   AsyncAPI 3: Socket.IO events
      src/jobs/             #   queue job payload schemas (one file per job)
      src/generated/        #   typed client + types generated from spec/ (never hand-edited)
    db/                     # data layer shared by api, worker, mcp (own package.json, AGENTS.md) (inferred: needed so one entity is defined once, M4)
      migrations/sqlite/    #   NNNN_name.sql, ordered (inferred: SQL is language neutral)
      migrations/mongo/     #   NNNN_name.ts, collection and index setup (inferred: no usable Mongo migration tool in the data-layer spike)
```

Placement identical in both trees:
- Unit tests: next to the file they test, `name.test.ts` (Nest/React/Go all show tests beside code: React legacy docs "locate CSS, JS, and tests together"; Go `modname_test.go` beside `modname.go`).
- Integration and e2e tests: in a `test/` folder inside the app (Nest: "Keep your e2e test files inside the test directory"); web browser tests in `apps/web/e2e/`.
- Specs: only in `packages/contracts/spec/`. Apps never hold a spec.
- Migrations: only in `packages/db/migrations/`.
- Env: `.env.example` at the root is the only template; each app reads its variables through ONE file `src/config.ts` (inferred; bulletproof-react has `config/` for "exported env variables").
- Docker: one `Dockerfile` per app, built from the repo root with `turbo prune <app> --docker` (turbo docs).
- Agent files: root `AGENTS.md` + `CLAUDE.md`; one `AGENTS.md` + `CLAUDE.md` per app and per package.
- No `package.json` below `apps/*` or `packages/*` (turbo: no nested packages).
- Imports between packages go through the package name (`@rnb/contracts`, `@rnb/db`), never through relative paths into another package (turbo "exports" entrypoints).

## Tree A. Feature-first

Sources for the pattern: NestJS feature modules; bulletproof-react `features/`; Nx "Group libraries by the application or business domain"; React legacy docs "grouped by feature or route"; Bogard (vertical slice); FSD slices (web only).

```
apps/api/
  src/
    main.ts                    # bootstrap only
    app.module.ts              # imports every feature module
    config.ts                  # the only place that reads process.env
    shared/                    # cross-feature code: auth guard, error filter, rate limiter, logger
    features/
      quakes/                  # one folder per feature. Same file set in each
        quakes.module.ts
        quakes.controller.ts   # HTTP routes + Socket.IO gateway for this feature
        quakes.service.ts
        quakes.dto.ts          # request/response types; must match packages/contracts/spec
        quakes.service.test.ts
      watch-areas/
      alerts/
      auth/
      webhooks/
      health/
  test/                        # e2e: <feature>.e2e.test.ts

apps/worker/
  src/
    main.ts                    # starts consumers + scheduler
    config.ts
    shared/                    # queue client, retry policy, idempotency helper
    features/
      match-quake/             # one folder per job
        match-quake.job.ts     # the handler
        match-quake.schedule.ts# only if it runs on a timer
        match-quake.job.test.ts
      poll-feed/
      send-webhook/
  test/

apps/mcp/
  src/
    main.ts  config.ts  shared/
    features/
      quakes/                  # tools + resources for one feature
        quakes.tools.ts
        quakes.resources.ts
        quakes.tools.test.ts
      watch-areas/
  test/

apps/web/
  index.html                   # Vite entry (Vite: index.html is front and centre)
  src/
    app/                       # router, providers, entry
    shared/                    # ui kit, api client wrapper, hooks used by 2+ features
    features/
      quakes/
        api/                   # hooks over the generated client
        components/
        quakes.test.tsx
      watch-areas/
      auth/
  e2e/

packages/db/src/
  quakes/                      # one folder per entity
    quake.entity.ts            # type
    quake.repository.ts        # interface only
    quake.sqlite.ts            # adapter
    quake.mongo.ts             # adapter
    quake.repository.test.ts   # same contract test run on both adapters
  watch-areas/  alerts/  users/
  index.ts                     # exports repository interfaces + createDb(DB_TYPE)
```

Rules (tree A):
- New endpoint: add the path to `packages/contracts/spec/openapi.yaml`, regenerate; open the feature folder in `apps/api/src/features/<feature>/` (create the folder and a module if the feature is new); add the route to `<feature>.controller.ts`, logic to `<feature>.service.ts`; add `<feature>.service.test.ts` cases and an e2e case in `apps/api/test/<feature>.e2e.test.ts`.
- New queue job: add the payload schema `packages/contracts/src/jobs/<job>.ts`; add the folder `apps/worker/src/features/<job>/` with `<job>.job.ts` and `<job>.job.test.ts`; register it in `apps/worker/src/main.ts`; add `<job>.schedule.ts` only for timed jobs.
- New entity: add `packages/db/src/<entity>/` with entity, repository interface, sqlite adapter, mongo adapter and one contract test; add `packages/db/migrations/sqlite/NNNN_<entity>.sql` and `packages/db/migrations/mongo/NNNN_<entity>.ts`; export the interface from `packages/db/src/index.ts`. Service code changes only to use it.
- New test: beside the file as `<name>.test.ts`; e2e in the app's `test/`; repository tests run against both DBs in `packages/db`.

## Tree B. Layer-first

Sources for the pattern: React legacy docs "grouping by file type"; the 3-tier habit that Bogard argues against; Ben Johnson's "Rails-style layout" (his flawed approach #2, quoted as a description of the layout, not as an endorsement). Rules and tests stay in the same places as tree A.

```
apps/api/
  src/
    main.ts                    # bootstrap only
    app.module.ts              # registers every controller and service
    config.ts                  # the only place that reads process.env
    controllers/               # HTTP routes + Socket.IO gateways: quakes.controller.ts, watch-areas.controller.ts, ...
    services/                  # business logic: quakes.service.ts, ...
    dto/                       # request/response types: quakes.dto.ts, ...
    guards/                    # auth, rate limit
    filters/                   # error mapping
  test/                        # e2e: <feature>.e2e.test.ts (same place as tree A)
  (unit tests stay beside their file: controllers/quakes.controller.test.ts, services/quakes.service.test.ts)

apps/worker/
  src/
    main.ts  config.ts
    handlers/                  # one file per job: match-quake.job.ts, poll-feed.job.ts, send-webhook.job.ts (+ .test.ts)
    schedules/                 # one file per timed job
    queue/                     # queue client, retry policy, idempotency helper
  test/

apps/mcp/
  src/
    main.ts  config.ts
    tools/                     # one file per tool group: quakes.tools.ts, watch-areas.tools.ts (+ .test.ts)
    resources/                 # quakes.resources.ts
  test/

apps/web/
  index.html
  src/
    main.tsx  router.tsx  providers.tsx
    pages/                     # one file per route
    components/                # all components, shared or not
    hooks/                     # all hooks
    api/                       # hooks over the generated client
    lib/                       # utilities
  e2e/

packages/db/src/
  entities/                    # quake.entity.ts, watch-area.entity.ts, ...
  repositories/                # interfaces only: quake.repository.ts, ...
  adapters/
    sqlite/                    # quake.sqlite.ts, ...
    mongo/                     # quake.mongo.ts, ...
  tests/                       # contract tests run on both adapters (unit tests of adapters stay beside them)
  index.ts                     # exports repository interfaces + createDb(DB_TYPE)
```

Rules (tree B):
- New endpoint: add the path to `packages/contracts/spec/openapi.yaml`, regenerate; add the route to `apps/api/src/controllers/<feature>.controller.ts`, logic to `apps/api/src/services/<feature>.service.ts`, types to `apps/api/src/dto/<feature>.dto.ts` (create all three if the feature is new and register in `app.module.ts`); add cases to the service test beside it and an e2e case in `apps/api/test/<feature>.e2e.test.ts`.
- New queue job: add the payload schema `packages/contracts/src/jobs/<job>.ts`; add `apps/worker/src/handlers/<job>.job.ts` and its test beside it; register in `apps/worker/src/main.ts`; add `apps/worker/src/schedules/<job>.schedule.ts` only for timed jobs.
- New entity: add `packages/db/src/entities/<entity>.entity.ts`, `repositories/<entity>.repository.ts` (interface), `adapters/sqlite/<entity>.sqlite.ts`, `adapters/mongo/<entity>.mongo.ts`, a contract test in `tests/`; add both migrations; export from `index.ts`.
- New test: beside the file as `<name>.test.ts`; e2e in the app's `test/`; repository contract tests in `packages/db/src/tests/`.

## What changes for Go

Sources: go.dev "Organizing a Go module" (server project: `cmd/` and `internal/`), go.dev module reference (go.work), Ben Johnson (root package for domain types, subpackages by dependency). The monorepo root, `packages/contracts/spec/`, migrations, compose, `.env.example`, root agent files and Dockerfile-per-app stay the same. Changes:

- Each Go app is its own Go module: `apps/api/go.mod`, with `cmd/api/main.go` and `internal/...`. go.dev: "keep the Go packages implementing the server's logic in the internal directory" and keep commands in `cmd`.
- Turbo only sees a directory that has a `package.json` (turbo docs). A Go app needs a thin `package.json` whose scripts call `go build ./...` and `go test ./...` so turbo can cache and filter it (inferred, not in any doc I read).
- `go.work` at the repo root, listing the Go apps, is optional. The Go reference says committing it is "generally inadvisable", but allows it "when the modules in a repository are developed exclusively with each other but not together with external modules". Only the react-nestjs-boilerplate Go modules would be in it, so committing it fits the exception (inferred reading).
- Go cannot import the TS `packages/db`. SQL migrations in `packages/db/migrations/sqlite/` stay shared (plain SQL files); each Go app has its own repository layer and a Mongo adapter (data-layer spike: no single Go ORM covers SQLite and Mongo, see `docs/research/data-layer.md`). Everything under `packages/contracts/spec/` feeds code generation (oapi-codegen, plan section 16) into `internal/api/gen/` (generated, never edited).
- Unit tests: `<name>_test.go` in the same directory (go.dev layout page shows `modname_test.go` beside `modname.go`). Integration tests: `apps/api/test/` as a separate package, or `_test.go` files with Testcontainers (inferred).
- Tree A in Go: `internal/<feature>/` packages, each with `handler.go`, `service.go`, `<feature>_test.go`; shared code in `internal/platform/`. Entity: `internal/<feature>/repository.go` (interface) plus `repository_sqlite.go`, `repository_mongo.go`. Job: `internal/jobs/<job>/` or inside the feature package. New endpoint: route in `handler.go`, logic in `service.go`.
- Tree B in Go: `internal/handler/`, `internal/service/`, `internal/repository/{sqlite,mongo}/`, `internal/model/`. Warning from the sources: Ben Johnson says layer/module-named packages "end up with terrible names like users.User" and risk circular dependencies; so in Go, tree B may lose on package naming and import cycles. That is a prediction to test, not a measured result. Ben Johnson's own layout is a third Go shape (root package = domain types, subpackages by dependency such as `postgres`, `http`, `mock`); it is listed as a candidate but not one of the two trees.
- Worker, MCP and web: worker and MCP follow the same `cmd/` + `internal/` rule. The React app does not change (Vite, TS).
