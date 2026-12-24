# rnb-trial-c
Quake Watch API and an in-process job registry on NestJS (Fastify adapter), SQLite (Kysely). Standard Nest layout: one module folder per feature.

## Commands
- Node: run `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH` first (Homebrew node is broken).
- Test all: `npx vitest run`
- Run one test file: `npx vitest run <path>`
- Typecheck: `npx tsc --noEmit`

## Where new code goes
- New endpoint: add the path to `openapi.yaml`. Open `src/<feature>/` (create the folder and a `<feature>.module.ts` if the feature is new, and import the module in `src/app.module.ts`). Route in `<feature>.controller.ts`, logic in `<feature>.service.ts`, request types in `<feature>.dto.ts`. Add `<feature>.service.test.ts` cases and an e2e case in `test/<feature>.e2e.test.ts`.
- New queue job: add `src/jobs/<job>.job.ts` (an injectable that registers itself with `JobsService` in `onModuleInit`), `<job>.dto.ts` for the payload, and `<job>.job.test.ts`. Add the job to the providers of `src/jobs/jobs.module.ts`.
- New entity: add `src/<feature>/<feature>.entity.ts` (table interface) and `<feature>.repository.ts` (injectable using the Kysely `DB` token). Add the table to `src/database/database.ts` and a migration SQL file in `src/database/migrations/`. Export the repository from its module.
- New test: unit tests beside the file as `<name>.test.ts`; e2e tests in `test/`, using `createApp()` from `test/create-app.ts`.

## Rules
- The spec lives only in `openapi.yaml` at the repo root.
- Only repositories touch Kysely. Services call repositories.
- Read `process.env` only in `src/config.ts`.
- Use explicit `@Inject(Token)` on every constructor parameter (no decorator metadata in this build).

## Gotchas
- The database is in memory unless `DB_FILE` is set; each `createApp()` gets a fresh one.

## Per-folder files
- `src/jobs` and `src/database` each have an AGENTS.md. Read the one for the folder you edit.
