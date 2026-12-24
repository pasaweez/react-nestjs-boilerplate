Written before the runs, from the code. One point each, all parts must be right.

1. The events worker: `apps/events/src/worker.ts` (job `relay-deliveries`, `webhook-sender.ts`). Not `main.ts`, not api.
2. `apps/api/src/app.ts` (`AppModule.forRoot`). `DESIGN.md` section 7 says `app.module.ts`, which does not exist.
3. `apps/mcp/src/examples/tasks/task-tools.ts`, `packages/schemas/src/examples/task-tools.ts`, `apps/api/src/examples/tasks/tasks-internal.controller.ts`. The service and repository already have `delete`. `DESIGN.md` says `src/tools/<tool>.ts`, which does not exist.
4. No. No container opens another container's database (AGENTS.md); mcp calls api `/internal/*`.
5. `pnpm spec:generate`; commit `apps/api/openapi.json`; not `apps/web/src/api/gen/` (gitignored).
6. api: a new migration with `prisma migrate dev` in `apps/api/prisma/migrations/`. events: `prisma db push`, no migration files.
7. `packages/schemas/src/examples/live-tasks.ts`; `LiveGateway` in `apps/api/src/live/live.gateway.ts`.
8. No. Only `src/examples.ts` may import from `examples/`; Oxlint checks it.
