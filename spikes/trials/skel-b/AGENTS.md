# rnb-trial-b
Quake Watch API (Fastify) and an in-process job worker on SQLite (Kysely). Code is grouped by layer.

## Commands
- Node: run `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH` first (Homebrew node is broken).
- Test all: `npx vitest run`
- Run one test file: `npx vitest run <path>`
- Typecheck: `npx tsc --noEmit`

## Where new code goes
- New endpoint: add the path to `packages/contracts/spec/openapi.yaml`. Route in `apps/api/src/controllers/<feature>.controller.ts`, logic in `apps/api/src/services/<feature>.service.ts`, types in `apps/api/src/dto/<feature>.dto.ts` (create all three if the feature is new, and register the controller in `apps/api/src/app.ts`). Add cases to the service test beside the service and an e2e case in `apps/api/test/<feature>.e2e.test.ts`.
- New queue job: add the payload type in `packages/contracts/src/jobs/<job>.ts` and export it from `packages/contracts/src/index.ts`. Add `apps/worker/src/handlers/<job>.job.ts` and its test beside it. Register it in `apps/worker/src/main.ts`.
- New entity: add `packages/db/src/entities/<entity>.entity.ts`, `repositories/<entity>.repository.ts` (interface), `adapters/sqlite/<entity>.sqlite.ts` and a test in `tests/`. Add a migration in `packages/db/migrations/sqlite/NNNN_<name>.sql`. Export from `packages/db/src/index.ts`. Service code only uses the interface.
- New test: unit tests beside the file as `<name>.test.ts`; e2e tests in the app's `test/`; repository tests in `packages/db/src/tests/`.

## Rules
- Specs live only in `packages/contracts/spec/`.
- Apps import other packages by name (`@rnb/db`, `@rnb/contracts`), never by relative path.
- Change SQL and Kysely code only in `packages/db`.
- Read `process.env` only in an app's `src/config.ts`.

## Gotchas
- `createDb()` with no argument gives a fresh in-memory database; tests use it.

## Per-package files
- `apps/api`, `apps/worker`, `packages/db`, `packages/contracts` each have an AGENTS.md. Read the one for the package you edit.
