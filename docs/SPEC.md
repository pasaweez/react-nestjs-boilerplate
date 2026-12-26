# What each feature does

The rules the code follows, and the test that proves each one. The ids (K1, E1) are used in code comments and test names. How the parts fit together is in [ARCHITECTURE.md](ARCHITECTURE.md).

- **Core** (K1 to K8) stays in every project. It has no business domain.
- **Examples** (E1 to E5, E7, E8) live in `examples/` folders and can be removed. Six of them use one `tasks` resource.

## Core

### K1. Account and sign-in

- Email and password, with optional two-factor codes (TOTP). A code works once.
- Passkeys, with user verification required.
- One OIDC provider. `compose.yaml` has a mock provider for local use.
- Tests: `apps/api/src/auth/`, `apps/web/e2e/auth.spec.ts`

### K2. API boundary

- Every route needs a session, unless it is marked `@Public()`.
- `events` answers only calls with the internal token.
- Tests: `boundary.test.ts` calls every route with no session and compares the open ones with a fixed list; `scripts/test/cross/internal-token.test.ts`

### K3. Webhook delivery

- A user has at most 5 endpoints. Each one subscribes to event types from the catalog.
- Events are signed with Standard Webhooks. The `webhook-id` stays the same on every attempt.
- A delivery has 10 attempts: at once, then after 5 s, 5 min, 30 min, 2 h, 5 h, 10 h, 14 h, 20 h and 24 h (`deliveries/attempt.ts`). After the last one it is `dead`.
- A 410 answer makes the delivery `dead` and turns the endpoint off.
- `webhook.test` has one attempt. A second test while one is pending gets 409.
- The worker deletes finished deliveries after `DELIVERY_RETENTION_DAYS` (30, at least 7). The minimum is longer than the retries of the fan-out job (about 6 days), so the dedup key outlives them.
- Tests: `event-path.test.ts` and `webhook-endpoints.test.ts` in `scripts/test/cross/`

| Step | Interval and size | Lease | Where |
|---|---|---|---|
| Outbox to Redis | Every 1 s, at most 500 rows | 5 s | `apps/api/src/outbox/outbox.jobs.ts` |
| Fan-out | 20 attempts, set in `outbox.jobs.ts` | - | `apps/events/src/jobs/fan-out-event/` |
| Send | 10 senders; 10 s for DNS, 15 s for the request | 60 s | `apps/events/src/jobs/relay-deliveries/`, `packages/nest-common/src/webhook-sender.ts` |

### K4. MCP auth

- An MCP client signs in with OAuth (code and PKCE) or sends an API key.
- Clients are created with `apps/api/scripts/seed-mcp-client.ts`. They cannot register themselves.
- The user sees connected apps in **Security** settings and can revoke them.
- One core tool: `whoami`.
- Tests: `scripts/test/cross/mcp-auth.test.ts`

### K5. API documents

- `openapi.json` holds the public and private routes and the webhook events. `asyncapi.yaml` holds the socket events. Both come from the code, and `pnpm spec:check` fails when they are old.
- `B/api/docs` on `api` shows the reference. `B` is `BASE_PATH`.
- Tests: `apps/api/src/docs/spec.test.ts`

### K6. Run and ship

- `docker compose up --wait` starts everything. CI runs the same stack in the browser tests.
- `api` starts and serves requests while Redis is down. The outbox continues when Redis is back.
- Every timed job in `api` uses one queue, `api-schedules`. At start, `api` removes schedules that are no longer in the code.
- Tests: `apps/api/src/jobs/jobs.test.ts`, `apps/web/e2e/compose.spec.ts`

### K7. Example removal

- By hand, with the steps under "Remove the examples" in the root `README.md`. There is no script (ADR-0040).

### K8. Web text

- The web app has English and Thai, in the message catalogs `apps/web/src/locales/`.
- The first language is the saved choice, else the first browser language that the app has, else English.
- A button for each language is on the sign-in, sign-up, consent and signed-in pages. It changes the page in place and saves the choice in the browser. `<html lang>` follows it.
- Dates and country names follow the language. Thai shows Buddhist years, except for task due dates.
- The catalog loads before the first page shows. If it cannot load, English loads. If that fails, the page shows an error, not a blank page.
- Common errors from Better Auth show in the language. Text from the API and from `packages/schemas` shows as it is.
- `pnpm check` fails when the catalog does not match the code.
- Tests: `apps/web/src/i18n.test.ts` (order of detection), `apps/web/e2e/language.spec.ts` (Thai browser, switch, failed load). The other e2e tests read the English text.

## Examples

### The task

| Field | Rule |
|---|---|
| `title` | 1 to 200 characters after trim |
| `status` | `todo`, `doing` or `done` |
| `dueAt` | Date and time with offset, or null |
| `completedAt` | Set by the server when the status becomes `done`, cleared when it changes back |
| `ownerId` | Set by the server, never by the client |

A user has at most 500 tasks.

### E1. Tasks

- Create, list, change and delete at `B/api/v1/tasks`. The task of another user answers 404.
- The list answers `{ items, nextCursor }`, newest first by `createdAt`, then by `id`. `nextCursor` is `null` on the last page.
- Query: `state` (`open` is `todo` and `doing`, or `done`; absent is all), `limit` 1 to 100 (default 20) and `cursor`. A bad value or an unknown field is a 400.
- A cursor holds a position and no user data. It still works when its row is deleted, and with another user's cursor you see only your own tasks.
- The page shows two lists, open and done. Each keeps its cursor in the URL.
- Proof: `tasks.test.ts`, "Tasks are private to their owner"

### E2. Public holidays

- `GET B/api/v1/public/holidays?year=<yyyy>` is open to anyone, with a limit per client IP. The task form shows a hint when the due date is a holiday.
- The data comes from the OpenHolidays API for the country in `HOLIDAY_COUNTRY`. Only nationwide holidays count.
- One call at a time for each year: 2 s per attempt, 3 attempts, then no new call for 30 s. A year stays fresh for 24 h. After that the old list is served, marked `stale`, while a refresh runs. With no list at all the answer is 503.
- An empty list does not say whether the country is covered. `api` logs a warning.
- **The licence notice is required.** The data is under ODbL-1.0. The answer (`notice`), the hint and the example README show it. We found no terms page and no published rate limit for the API.
- Nager.Date is not used, because commercial use needs a sponsorship.
- Proof: `holidays.test.ts`, "Upstream down, cached value served"

### E3. Due reminders

- Every 60 s, a timed job finds open tasks that are due within 60 minutes and raises `task.reminder`, once for each due date. A new due date gets a new reminder.
- A task that is due before the next scan gets none.
- Proof: `task-reminders.test.ts`, "One reminder per due date"

### E4. Live tasks

- A change, also one through MCP, sends `task.changed` to the open pages of the owner. A reminder sends `task.reminder`, which shows a line, also for a task on another page.
- The page loads both lists again on each `task.changed` and on each connect, because signals are lost while it is offline.
- A row in edit mode stays as it is until the edit ends.
- A reminder shows only in a page that is open at that time, and a reload clears it. The webhook is the lasting one.
- Proof: `live-tasks.test.ts`, "Changes and reminders reach the open pages of the owner only"

### E5. Task webhooks

- A change to `done` raises `task.completed`, in the same transaction. A task that is created as `done` raises nothing.
- Proof: `scripts/test/cross/examples/task-completed.test.ts`, "Completing a task writes one delivery per endpoint"

### E7. Task tools

- MCP tools `list_tasks`, `create_task` and `complete_task`. Every app that the user allows can use all three, and the consent page says so.
- `list_tasks` answers a page like E1. It takes `status`, `dueBefore`, `limit` and `cursor`.
- Proof: `scripts/test/cross/examples/task-tools.test.ts`, "Inspector lists and calls every task tool"

### E8. Attachments

- A task can have files: PNG, JPEG or PDF, at most 5 MB each. A user has at most 20 files.
- The first bytes of the content decide the type. The file name and the `Content-Type` of the client are never used for it.
- `POST /v1/tasks/:id/attachments` takes one file in the field `file`. `GET` on the same path lists the files of the task. `GET /v1/attachments/:id/file` downloads one and `DELETE /v1/attachments/:id` removes it.
- Errors: 400 when the request is not one file in `file`, 409 at the limit of 20, 413 over 5 MB, 415 for another type. A `Content-Type` that `api` cannot read at all is also 415.
- The task or file of another user is a 404. It and the 409 come before the body is read.
- `api` names the stored file itself. The name from the client is kept for display only, at most 255 characters, with no control characters.
- A download is an attachment with `nosniff` and `Cache-Control: private, no-store`.
- Deleting a file or its task removes the rows first, then the files. A crash or a stop, during an upload or between the two steps, can leave a file with no row. No route serves it, and nothing removes it. A file that cannot be removed is logged.
- A change of the files sends `task.changed`.
- Proof: `apps/api/src/examples/tasks/attachments.test.ts`, "a file over 5 MB is a 413 and no part of it stays"

## Not built

- **Incoming webhooks** (E6, a triage inbox). Nothing needs them yet. The design is in the [old spec](https://github.com/pasaweez/react-nestjs-boilerplate/blob/d1bdd93b113c8db5e484ad1ee2a850dedfbc58bb/docs/spec/SPEC.md#e6-triage-inbox-inbound-webhook).
- **A second `api` process.** See [Limits](ARCHITECTURE.md#limits).
