# apps/api
Fastify REST API. Entry: `src/main.ts` (listen), `src/app.ts` (`buildApp(db)` registers every feature).

## Where things go
- One folder per feature in `src/features/<feature>/`: `<feature>.controller.ts` (a Fastify plugin factory taking `repos`), `<feature>.service.ts`, `<feature>.dto.ts`, `<feature>.service.test.ts`.
- Cross-feature code (auth hook, error handler) goes in `src/shared/`.
- Private routes use `requireUser` from `src/shared/auth.ts` (bearer token = user id).
- E2E tests in `test/<feature>.e2e.test.ts` use `buildApp(createDb())` and `app.inject`.

## Must not
- Import from `apps/worker`.
- Read `process.env` outside `src/config.ts`.
- Put SQL or Kysely calls here; use the repositories from `@rnb/db`.
