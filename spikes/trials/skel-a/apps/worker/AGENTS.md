# apps/worker
In-process job registry, no Redis. Entry: `src/main.ts` (`createWorker(db)` registers jobs and returns `runJob(name, payload)`).

## Where things go
- One folder per job in `src/features/<job>/`: `<job>.job.ts` (handler factory taking `repos`), `<job>.job.test.ts`.
- Registry and helpers shared by jobs go in `src/shared/`.
- Register every job in `src/main.ts`.
- Payload types live in `packages/contracts/src/jobs/<job>.ts`.

## Must not
- Import from `apps/api`.
- Read `process.env` outside `src/config.ts`.
- Put SQL or Kysely calls here; use the repositories from `@rnb/db`.
