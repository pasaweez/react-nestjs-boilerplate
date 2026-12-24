# Tasks (example E1)

## Capabilities

1 (auth and private REST), 3 (API docs), 10 (database).

## Key files

- `tasks.controller.ts`: the five `/v1/tasks` routes.
- `tasks.service.ts`: the `completedAt` rule, the task limit and the 404.
- `tasks.repository.ts`: the storage interface, scoped to one owner.
- `tasks.prisma-repository.ts`: SQLite storage.
- `tasks.module.ts`: the Nest module that `src/examples.ts` lists.
- `apps/api/prisma/schema/examples/task.prisma`: the table.
- `packages/schemas/src/examples/tasks.ts`: the zod schemas and the limit.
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

`tasks.test.ts`, "Tasks are private to their owner".
