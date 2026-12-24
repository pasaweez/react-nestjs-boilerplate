# apps/api
Fastify REST API. Entry: `src/main.ts` (listen), `src/app.ts` (`buildApp(db)` registers every controller).

## Where things go
- `src/controllers/<feature>.controller.ts`: a Fastify plugin factory taking `repos`.
- `src/services/<feature>.service.ts`: business logic, with `<feature>.service.test.ts` beside it.
- `src/dto/<feature>.dto.ts`: request and response types.
- `src/guards/`: auth (`requireUser`, bearer token = user id). `src/filters/`: error mapping.
- E2E tests in `test/<feature>.e2e.test.ts` use `buildApp(createDb())` and `app.inject`.

## Must not
- Import from `apps/worker`.
- Read `process.env` outside `src/config.ts`.
- Put SQL or Kysely calls here; use the repositories from `@rnb/db`.
