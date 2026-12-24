# apps/worker
In-process job registry, no Redis. Entry: `src/main.ts` (`createWorker(db)` registers jobs and returns `runJob(name, payload)`).

## Where things go
- `src/handlers/<job>.job.ts`: one file per job (handler factory taking `repos`), with `<job>.job.test.ts` beside it.
- `src/queue/`: the registry and helpers shared by jobs.
- `src/schedules/<job>.schedule.ts`: only for jobs that run on a timer.
- Register every job in `src/main.ts`.
- Payload types live in `packages/contracts/src/jobs/<job>.ts`.

## Must not
- Import from `apps/api`.
- Read `process.env` outside `src/config.ts`.
- Put SQL or Kysely calls here; use the repositories from `@rnb/db`.
