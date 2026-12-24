# rnb-trial-a
Quake Watch API (Fastify) and an in-process job worker on SQLite (Kysely). Code is grouped by feature.

## Commands
- Node: run `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH` first (Homebrew node is broken).
- Test all: `npx vitest run`
- Run one test file: `npx vitest run <path>`
- Typecheck: `npx tsc --noEmit`

## Where new code goes
- New endpoint: add the path to `packages/contracts/spec/openapi.yaml`. Open `apps/api/src/features/<feature>/` (create the folder if the feature is new). Route in `<feature>.controller.ts`, logic in `<feature>.service.ts`, types in `<feature>.dto.ts`. Register a new controller in `apps/api/src/app.ts`. Add `<feature>.service.test.ts` cases and an e2e case in `apps/api/test/<feature>.e2e.test.ts`.
- New queue job: add the payload type in `packages/contracts/src/jobs/<job>.ts` and export it from `packages/contracts/src/index.ts`. Add the folder `apps/worker/src/features/<job>/` with `<job>.job.ts` and `<job>.job.test.ts`. Register it in `apps/worker/src/main.ts`.
- New entity: add `packages/db/src/<entity>/` with the entity, repository interface and sqlite adapter. Add a migration in `packages/db/migrations/sqlite/NNNN_<name>.sql`. Export from `packages/db/src/index.ts`. Service code only uses the interface.
- New test: unit tests beside the file as `<name>.test.ts`; e2e tests in the app's `test/`.

## Rules
- Specs live only in `packages/contracts/spec/`.
- Apps import other packages by name (`@rnb/db`, `@rnb/contracts`), never by relative path.
- Change SQL and Kysely code only in `packages/db`.
- Read `process.env` only in an app's `src/config.ts`.

## Gotchas
- `createDb()` with no argument gives a fresh in-memory database; tests use it.

## Per-package files
- `apps/api`, `apps/worker`, `packages/db`, `packages/contracts` each have an AGENTS.md. Read the one for the package you edit.
