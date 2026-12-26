# Tasks (examples E1, E3, E4, E5, E7 and E8)

## What it shows

- E1: private REST, API docs and the database.
- E3, the due-date reminder: a timed job and an outgoing webhook.
- E4, live updates: Socket.IO.
- E5, the `task.completed` webhook: the outbox, the queue and an outgoing webhook.
- E7, the MCP tools: the MCP server.
- E8, attachments: a file upload and download.

## Key files

- `tasks.controller.ts`: the five `/api/v1/tasks` routes. The list is paged.
- `tasks-internal.controller.ts`: the `/internal/tasks/*` routes, for mcp only.
- `tasks.service.ts`: the `completedAt` rule, the task limit, the 404, and when `task.completed` is raised: only when a task changes to done, not when it is created as done.
- `task-reminders.ts`: the timed job. Every 60 s it raises `task.reminder` for each open task due within 60 minutes, once per due date. A task whose due date passes before the next scan (it is under 60 s away, or api was down) gets none.
- `tasks.repository.ts`: the storage interface.
- `tasks.prisma-repository.ts`: SQLite storage. The task change and its event are one transaction.
- `attachments.controller.ts`: the four file routes, and the guard that answers before the body is read.
- `attachments.service.ts`: the file limit, the display name, and file removal after the row.
- `attachments.files.ts`: streams to disk and reads the type from the first bytes.
- `attachments.repository.ts` and `attachments.prisma-repository.ts`: the storage of the rows.
- `attachments.config.ts`: `ATTACHMENTS_DIR`.
- `apps/api/prisma/schema/examples/attachment.prisma`: the table.
- `packages/schemas/src/examples/attachments.ts`: the zod schema, the types and the limits.
- `apps/web/src/examples/tasks/attachments.tsx`: the files in a task row.
- `apps/web/e2e/examples/attachments.spec.ts` and `attachments-compose.spec.ts`: the browser tests.
- `tasks.module.ts`: the Nest module that `src/examples.ts` lists.
- `apps/api/prisma/schema/examples/task.prisma`: the table.
- `packages/schemas/src/examples/tasks.ts`: the zod schemas, the list query and page, and the limit.
- `packages/schemas/src/examples/task-completed.ts` and `task-reminder.ts`: the events. The webhooks page and `openapi.json` read them from the catalog.
- `apps/mcp/src/examples/tasks/task-tools.ts`: the tools `list_tasks`, `create_task` and `complete_task`. Their inputs are in `packages/schemas/src/examples/task-tools.ts`.
- `apps/web/src/routes/_authed/examples/tasks.tsx`: the route `/examples/tasks`, signed-in users only.
- `apps/web/src/examples/tasks/tasks.tsx`: the paged open and done lists, the status select, delete and the reminders.
- `packages/schemas/src/examples/live-tasks.ts`: the socket events `task.changed` and `task.reminder`. `asyncapi.yaml` reads them from the catalog. The service and the timed job send them through core's `LiveGateway`.
- `apps/web/src/examples/tasks/use-task-events.ts`: the socket of the page.
- `apps/web/src/examples/tasks/task-form.tsx`: the add and edit form.
- `apps/web/src/examples/tasks/local-time.ts`: `datetime-local` to ISO UTC and back.
- `apps/web/e2e/examples/tasks.spec.ts`, `live-tasks.spec.ts` and `paged-tasks.spec.ts`: the browser tests.

## Run

```sh
pnpm --filter @repo/api test src/examples/tasks
```

## Proof test

- E1: `tasks.test.ts`, "Tasks are private to their owner".
- E3: `task-reminders.test.ts`, "One reminder per due date".
- E4: `live-tasks.test.ts`, "Changes and reminders reach the open pages of the owner only".
- E5: `scripts/test/cross/examples/task-completed.test.ts`, "Completing a task writes one delivery per endpoint" (`pnpm test:repo`, needs Docker).
- E7: `scripts/test/cross/examples/task-tools.test.ts`, "Inspector lists and calls every task tool" (`pnpm test:repo`, needs Docker).
- E8: `attachments.test.ts`, "a file over 5 MB is a 413 and no part of it stays".
