# src/jobs
In-process job registry, no Redis. `JobsService.register(name, handler)` and `JobsService.run(name, payload)`.

## Where things go
- One file per job: `<job>.job.ts`, with `<job>.dto.ts` (payload type) and `<job>.job.test.ts`.
- A job is an `@Injectable()` that implements `OnModuleInit` and registers itself; add it to `providers` in `jobs.module.ts`.
- A job reads data only through repositories exported by the feature modules; import those modules in `jobs.module.ts`.

## Must not
- Import controllers.
- Read `process.env` outside `src/config.ts`.
