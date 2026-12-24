# Tasks (examples E1 and E5)

## Capabilities

E1: 1 (auth and private REST), 3 (API docs), 10 (database). E5, the `task.completed` webhook: 5 (queue), 8 (webhooks out).

## Key files

- `tasks.controller.ts`: the five `/v1/tasks` routes.
- `tasks.service.ts`: the `completedAt` rule, the task limit, the 404, and when `task.completed` is raised: only when a task changes to done, not when it is created as done.
- `tasks.repository.ts`: the storage interface, scoped to one owner.
- `tasks.prisma-repository.ts`: SQLite storage. The task change and its event are one transaction.
- `tasks.module.ts`: the Nest module that `src/examples.ts` lists.
- `apps/api/prisma/schema/examples/task.prisma`: the table.
- `packages/schemas/src/examples/tasks.ts`: the zod schemas and the limit.
- `packages/schemas/src/examples/task-completed.ts`: the event. The webhooks page and `openapi.json` read it from the catalog.
- `apps/web/src/routes/_authed/examples/tasks.tsx`: the route `/examples/tasks`, signed-in users only.
- `apps/web/src/examples/tasks/tasks.tsx`: the list, the status select and delete.
- `apps/web/src/examples/tasks/task-form.tsx`: the add and edit form.
- `apps/web/src/examples/tasks/local-time.ts`: `datetime-local` to ISO UTC and back.
- `apps/web/e2e/examples/tasks.spec.ts`: the browser test.

## Run

```sh
pnpm --filter @repo/api test src/examples/tasks
```

## Proof test

- E1: `tasks.test.ts`, "Tasks are private to their owner".
- E5: `scripts/test/cross/examples/task-completed.test.ts`, "Completing a task writes one delivery per endpoint" (`pnpm test:repo`, needs Docker).
