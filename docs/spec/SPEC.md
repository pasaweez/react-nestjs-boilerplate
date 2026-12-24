# react-nestjs-boilerplate examples spec (Step 4, rewrite)

Written 2026-12-20. Status: accepted by the owner on 2026-12-21. It replaces the Bangkok Air Alert spec that the owner accepted earlier on 2026-12-20. The owner then decided (last three lines of `docs/research/decisions.md`) that the boilerplate is domain-agnostic. Feature examples live inside the real apps under `examples/` folders, all on one neutral resource, `tasks`. They can be deleted and the build still passes. The other docs that must change are in `docs/spec/domain-agnostic-impact.md`.

Updated later on 2026-12-20 with the owner's picks (impact file part C, decisions.md last line): the MongoDB service is `events`; tasks live in api on SQLite (option B), so the event outbox moves to api (ADR-0041, ADR-0042, both proposed); the external API is OpenHolidays API with `HOLIDAY_COUNTRY` default `DE`; the package scope is `@repo/*`; "triage inbox", `tracker-stub` and the task limits as recommended.

Updated 2026-12-24: E2, E3, E4, E5 and E7 are built, for one api process. E6 is deferred, with the inbound webhook helper. Why: `spikes/example-need/README.md`.

Format, unchanged from the earlier spec. Each feature has a user story ("As a…, I want…, so that…", GOV.UK and Atlassian, sources.md 1.2 and 1.3) and acceptance tests in Gherkin Given/When/Then (Cucumber reference, sources.md 1.1). The set is the smallest end-to-end slice that touches every capability once, Patton's "walking skeleton" (sources.md 1.4).

Evidence labels used in the tests:
- "measured on the earlier demo": a spike measured this number on the weather or earthquake demo. The mechanism is the same; the tasks version has not run.
- "not run before": no spike behind it.

## 1. Goal and non-goals

Goal: a boilerplate with no business domain in its core. Capabilities are shown by small examples on `tasks`, and the examples can be deleted (3.2).

Non-goals (YAGNI):
- No projects, labels, assignees other than the owner, comments, attachments or sub-tasks. A task has a title, a status, a due date and an owner.
- No sharing between users. Every task is private to its owner.
- No email, push or LINE notifications. Webhooks and the live socket are the only outbound channels.
- No admin UI, no billing.
- No app in this repo for the weather demo. Bangkok Air Alert may become a separate repo later (owner decision, 2026-12-20).

## 2. The `tasks` resource

| Field | Type | Rule |
|---|---|---|
| `id` | string | server-made |
| `ownerId` | string | api user id; set by the server, never by the client |
| `title` | string | 1 to 200 chars after trim |
| `status` | enum | `todo`, `doing`, `done` |
| `dueAt` | datetime or null | ISO 8601 with offset |
| `completedAt` | datetime or null | set by the server when status becomes `done`, cleared when it leaves `done` |
| `createdAt`, `updatedAt` | datetime | server-made |

Why `tasks`: a due date gives the scheduler, the queue and the outbound webhook a real reason (owner direction, decisions.md 2026-12-20, compared with NestJS `cats`, TodoMVC todos, Prisma posts and RealWorld articles).

Field names follow the four fields the owner named (title, status, due date, owner). `dueAt` and `completedAt` use the `At` suffix that the rest of the schema already uses (`createdAt`, `observedAt` in the earlier spec). Design call, not measured.

## 3. Examples layout and the removal contract

### 3.1 Core and examples

Core stays in every project and is never inside an `examples/` folder. The inbound webhook helper (E6) in this list is not built:
- api: Better Auth (2FA TOTP with the replay hook, passkeys, OIDC, `mcp()` provider, API keys), users, `SessionGuard` + `@Public()`, internal token guard, `config.ts`, exception filter, `PrismaService`, Socket.IO gateway with the session handshake, inbound webhook verify + dedup helper, `/internal/api-keys/verify`, OpenAPI generation and Scalar, BullMQ bootstrap for api jobs, the event outbox (`OutboxEvent` table) and its relay that hands each event to BullMQ (ADR-0042).
- events (the MongoDB service, renamed from `alerts`, impact file C1): `PrismaService` (Prisma 6), internal token guard, worker entry with BullMQ bootstrap, webhook endpoints with SSRF checks, the `fan-out-event` consumer, deliveries with their attempt log, the delivery relay, a `webhook.test` event per endpoint. No example lives in events (section 7.4).
- mcp: server bootstrap, Origin and Host check, OAuth (JWKS) and API key auth, one core tool `whoami`.
- web: sign-in, `/settings/security`, `/settings/webhooks`, `/settings/api-keys`, the layout, the orval mutator.
- packages: `schemas` (core schemas), `nest-common` (exception filter base, ioredis provider, webhook sign and verify with several secrets).
- repo: `compose.yaml`, CI, agent files.

Examples live in these folders only:
- `apps/api/src/examples/<example>/`
- `apps/mcp/src/examples/<example>/`
- `apps/web/src/examples/<example>/`, `apps/web/src/routes/_authed/examples/` (signed-in pages under the URL `/examples/...`) and `apps/web/e2e/examples/`
- `packages/schemas/src/examples/`
- `scripts/test/cross/examples/` (tests that need more than one app)
- `apps/<app>/prisma/schema/examples/` (Prisma multi-file schema)
- `examples/` at the repo root: the tracker stub and `examples/compose.examples.yaml`

### 3.2 How core loads examples without depending on them

- Each Nest app and the mcp server has one file outside `examples/`: `src/examples.ts`, which exports the list of example modules (or tools). It is the only core file allowed to import from `examples/`.
- Removal is by hand, with the steps in `README.md` ("Remove the examples"): delete the example folders listed in 3.1, empty each `src/examples.ts`, regenerate the specs, the web client and the route tree. There is no script (ADR-0040, 2026-12-24).
- An Oxlint `no-restricted-imports` rule fails any import of `**/examples/**` from a core file. `src/examples.ts` and files inside an `examples/` folder may import examples.
- The tracker stub runs only with `docker compose -f compose.yaml -f examples/compose.examples.yaml up`. `compose.yaml` never names it.
- Prior art: react-boilerplate's `npm run clean` deletes the example app and moves blank templates in (`internals/scripts/clean.js`: `shell.rm('-rf', 'app/components/*')`, then `shell.mv('internals/templates/containers', 'app')`; checked with `gh api` on 2026-12-20). Here the blank state is the empty list, so nothing is moved.
- Migration after removal: on SQLite the dropped example tables need one new migration (`pnpm --filter @repo/api exec prisma migrate dev --name remove-examples`).

### 3.3 Each example README

Every example folder that has a README (one per example, in its main app folder) has these four parts and nothing else:
1. Which capability it shows (numbers from section 5).
2. Key files, one line each.
3. How to run it, as one command.
4. The one test that proves it works, by file and scenario name.

The table in section 4 fills these parts for each example.

## 4. Examples

Capability numbers are in section 5.

### E1. Tasks (private REST)
- Story: As a signed-in user, I want to create, list, edit and complete my tasks, so that I can track my work.
- Capabilities: 1, 3, 10 (SQLite).
- Routes (api, private): `GET /v1/tasks`, `POST /v1/tasks`, `GET /v1/tasks/{id}`, `PATCH /v1/tasks/{id}`, `DELETE /v1/tasks/{id}`. api serves them from its own SQLite file; no internal hop (owner pick C2, option B).
- Key files: `apps/api/src/examples/tasks/{tasks.module,tasks.controller,tasks.service,tasks.repository,tasks.prisma-repository}.ts`; `apps/api/prisma/schema/examples/task.prisma`; `packages/schemas/src/examples/tasks.ts`; `apps/web/src/routes/_authed/examples/tasks.tsx`; `apps/web/src/examples/tasks/` with orval hooks.
- Run: `pnpm --filter @repo/api test src/examples/tasks`
- Proof test: "Tasks are private to their owner".

### E2. Holiday check on due dates (public REST, external API, cache, rate limit)
- Story: As a user picking a due date, I want to see when the date is a public holiday, so that I don't set work for a day off.
- Capabilities: 2, 6, 11, 13.
- Route (api, public, throttled): `GET /v1/public/holidays?year=<yyyy>` for the country in `HOLIDAY_COUNTRY`. The task form shows a hint under the due date. The form uses the browser's own date input, which cannot mark days.
- External API: OpenHolidays API, keyless (section 6). Owner pick 2026-12-20 (impact file C3).
- Built for one api process (owner, 2026-12-24): the cache and the counts are in memory. ADR-0017 and ADR-0036 say what to change for two.
- Key files: `apps/api/src/examples/holidays/README.md` lists them.
- Run: `pnpm --filter @repo/api test src/examples/holidays`
- Proof test: "Upstream down, cached value served".
- Attribution (required): the data is under ODbL-1.0. The hint, the API answer (`notice`) and the example README show the notice in section 6. All go away with the example.

### E3. Due-date reminders (scheduler)
- Story: As a user with a task due soon, I want a reminder before the due time, so that I don't miss it.
- Capabilities: 4, 8 (out).
- Flow: `remind-due-tasks` runs every 60 s in the api process, because the tasks are in api's SQLite file and no other container opens it (ADR-0041). It finds tasks with status not `done`, `dueAt` within the next 60 min, and no reminder for that `dueAt`. One transaction marks them (`remindedDueAt = dueAt`) and appends one `task.reminder` event each, at most 100 tasks per transaction. The core event path (section 7.4) delivers the event to the user's webhook endpoints. E4 also shows it in the open page.
- A new `dueAt` differs from `remindedDueAt`, so it gets its own reminder. Nothing has to be cleared. The event key `<taskId>:<dueAt>` stops a second event for the same due date.
- No queue per reminder: the scan only writes to SQLite, and the outbox already retries the hand-off.
- A task whose due time passes before the next scan (it is under 60 s away, or api was down) gets no reminder.
- Key files: `apps/api/src/examples/tasks/task-reminders.ts`; `packages/schemas/src/examples/task-reminder.ts`.
- Run: `pnpm --filter @repo/api test src/examples/tasks`
- Proof test: "One reminder per due date".

### E4. Live task updates (Socket.IO)
- Story: As a user with the tasks page open in two tabs or devices, I want changes and reminders to appear at once, so that I don't have to reload.
- Capabilities: 7.
- Built for one api process (owner, 2026-12-24): api sends straight to its own sockets, with no Redis adapter and no queue. ADR-0010 says what to add for two.
- Events to the user's own room, `user:<id>`: `task.changed` (after create, update, delete and complete, also through MCP) and `task.reminder` (from E3). No anonymous rooms.
- The events are small signals: a task id, and the due date for a reminder. The page loads the list again over HTTP. It also does so on every connect, because events are lost while there is no connection.
- A row in edit mode stays on screen as it was until the edit ends, also when its task is deleted or finished elsewhere, so nothing typed is lost.
- Limit: a reminder shows only in a page that is open when it is sent, and a reload clears it. The webhook of E3 is the lasting one.
- Handshake (core, `apps/api/src/live/live.gateway.ts`): WebSocket only, a valid session, and an `Origin` equal to `WEB_URL`. The session is checked again before each event; a socket whose session ended is closed, and the page tries once more with its present cookie.
- Key files: `apps/api/src/examples/tasks/tasks.service.ts` and `task-reminders.ts` (send); `packages/schemas/src/examples/live-tasks.ts`; `apps/web/src/examples/tasks/use-task-events.ts`; `apps/api/asyncapi.yaml` (generated).
- Run: `pnpm --filter @repo/api test src/examples/tasks src/live`
- Proof test: "Changes and reminders reach the open pages of the owner only".

### E5. `task.completed` webhooks (outbound)
- Story: As a user who links tasks to another tool (for example a chat bot or an invoice system), I want a signed message when I complete a task, so that the other tool can act on it.
- Capabilities: 8 (out), 12 (through the core endpoint checks), 10, 5 (the hand-off queue).
- Flow: when `PATCH /v1/tasks/{id}` sets `status: done`, api writes the task update and one `OutboxEvent` row in one Prisma 7 `$transaction` on SQLite. The row's `eventKey` is `task.completed:<taskId>:<completedAt>` (unique). The core event path in section 7.4 then hands the event to events, which writes one `Delivery` per active endpoint subscribed to `task.completed`, signs (Standard Webhooks) and delivers. The example owns only the producer; the path is core. A task created with `status: done` raises nothing: only a change to done does.
- Key files: `apps/api/src/examples/tasks/tasks.service.ts` (raises the event) and `tasks.prisma-repository.ts` (writes both in one transaction); `packages/schemas/src/examples/task-completed.ts`; the `webhooks` block entry in `apps/api/openapi.json`.
- Run: `pnpm --filter @repo/api test src/examples/tasks`; the whole path: `pnpm test:repo`
- Proof test: "Completing a task writes one delivery per endpoint".

### E6. Triage inbox (inbound webhook)
- Deferred on 2026-12-24: nothing needs it today (`spikes/example-need/README.md`). The design below is kept, not built.
- Story: As a user whose issue tracker can send webhooks, I want new issues to land in a triage inbox, so that I choose which ones become tasks.
- Capabilities: 8 (in), 10 (SQLite).
- Term: Linear's docs call this "an issue intake inbox" (impact file C5). The name is an owner pick.
- Flow: `tracker-stub` (compose override only) sends signed `issue.created` deliveries to `POST /webhooks/tracker`. api verifies on the raw body, then inserts `webhook-id` and a `TriageItem` in one SQLite transaction. The user accepts an item (creates the task and sets the item state in one SQLite transaction, since both live in api) or dismisses it.
- Routes (api, private): `GET /v1/triage-items`, `POST /v1/triage-items/{id}/accept`, `POST /v1/triage-items/{id}/dismiss`.
- Key files: `apps/api/src/examples/triage/{triage.module,tracker-webhook.controller,triage.controller,triage.repository,triage.prisma-repository}.ts`; `apps/api/prisma/schema/examples/triage.prisma`; `examples/tracker-stub/send.ts`; `apps/web/src/routes/examples/triage.tsx`.
- Run: `pnpm --filter api test src/examples/triage`
- Proof test: "Same webhook-id ten times at once".

### E7. Task tools for AI agents (MCP)
- Story: As a user of an AI assistant, I want it to list, create and close my tasks, so that I don't need the web app.
- Capabilities: 9, 1 (writes go through api).
- Tools: `list_tasks` (status filter, due before), `create_task`, `complete_task`. Each calls api `/internal/tasks/*` with the user id from the token or key. All input goes in the body, never in the path. No scope limits the tools: every app the user allows can use all of them, and the consent page says so.
- Auth: core (OAuth through Better Auth `mcp()`, DCR off; or an API key, ADR-0031, ADR-0039).
- Key files: `apps/mcp/src/examples/tasks/task-tools.ts`; `packages/schemas/src/examples/task-tools.ts`; `apps/api/src/examples/tasks/tasks-internal.controller.ts`.
- Run: `pnpm test:repo` (`scripts/test/cross/examples/task-tools.test.ts`)
- Proof test: "Inspector lists and calls every task tool".

### Core features (not examples, kept after removal)

- K1. Account and sign-in: 2FA TOTP, passkeys, social login through a mock OIDC provider in compose. Capabilities 1, 10.
  - Passkeys require user verification (`userVerification: 'required'`), because a passkey sign-in skips TOTP and without verification it is one factor ([NIST SP 800-63B-4 App. B](https://pages.nist.gov/800-63-4/sp800-63b/syncable/)).
  - OIDC sign-in also skips TOTP. MFA there is the identity provider's job: the app does not check `acr` or `amr`, so it treats an OIDC sign-in as single-factor strength (the documented fallback of [OWASP ASVS 5.0 6.8.4](https://raw.githubusercontent.com/OWASP/ASVS/master/5.0/en/0x15-V6-Authentication.md)).
- K2. API boundary: public, private and internal REST with default deny. Capability 1, 2.
- K3. Webhook delivery: event outbox and relay in api, fan-out, deliveries and delivery relay in events, endpoints with SSRF checks, retry schedule, `webhook.test`. Capabilities 5, 8, 12.
- K4. MCP auth: OAuth and API keys, core tool `whoami`. Capability 9.
  - An MCP client may request `offline_access`. The access token lives 900 s. Each refresh token lives 30 days (Better Auth default, 2,592,000 s), and each refresh issues a new one with a new 30 days. It survives sign-out by design ([OIDC Back-Channel Logout 1.0, 2.7](https://openid.net/specs/openid-connect-backchannel-1_0.html)).
  - The user must be able to revoke a client ([OWASP ASVS 5.0 10.4.9](https://raw.githubusercontent.com/OWASP/ASVS/master/5.0/en/0x19-V10-OAuth-and-OIDC.md)); `/settings/security` has Revoke, which deletes the consent and the refresh tokens. See `docs/design/core-architecture.md`, Auth.
- K5. API docs: OpenAPI 3.1, AsyncAPI 3, Scalar, orval. Capability 3.
- K6. Run and ship: compose, CI, agent files. Capability 14.
- K7. Example removal: manual steps in `README.md`. Capability 15.

Story check (GOV.UK: "If you’re struggling to write the goal then you should reconsider"). K5, K6 and K7 have developer goals. They stay because capabilities 3, 14 and 15 need them.

## 5. Capability coverage

The 12 capabilities of the earlier spec (plan.md) are kept and renumbered in the order of the owner's list. Old numbers are in brackets. Three rows are new: 11 (rate limit, split out of old 2), 12 (SSRF control, ADR-0035) and 15 (example removal).

| # | Capability | Examples and core | Evidence |
|---|---|---|---|
| 1 | Auth (2FA TOTP, passkeys, mock-OIDC social login) and private REST [1] | K1, E1, E6, E7 | measured on the earlier demo (sec-hardening.md 4.5, better-auth.md); tasks API routes run (E1) |
| 2 | Public, private and internal REST with default deny [1, 2] | K2, E2 | 0 of 43 routes public by mistake (two-services.md 2.3) |
| 3 | zod + OpenAPI + Scalar + orval hooks [11] | E1, K5 | WEAK: code-first `webhooks` block untested (mcp-apidocs.md 3.4) |
| 4 | Job schedulers [4] | E3 | 30 of 30 ticks, 2 instances (queue-scheduler.md 3.5) |
| 5 | BullMQ queue [5] | K3 (event hand-off) | measured on the earlier demo; the api-to-events hand-off not run before |
| 6 | Outbound HTTP client with timeout and retry [6] | E2 | run against a fake upstream (E2) |
| 7 | Socket.IO live push [3] | E4 | one process: `live.gateway.test.ts`. Two: 500 of 500 on the earlier demo (two-services.md 2.5), not built |
| 8 | Standard Webhooks out (outbox) and in (signature + dedup) [7] | K3, E3, E5, E6 | out: Mongo delivery claim 0 duplicates in 20 of 20 and the SQLite claim statement 0 in 10 of 10 on `node:sqlite` (outbox-mongo.md 3.3); the Prisma 7 SQLite path and the hand-off are untested (section 7.4); in: raw body beside Better Auth untested |
| 9 | MCP server with OAuth and API keys [8] | K4, E7 | two-services.md 2.4, sec-hardening.md 4.2 to 4.4 |
| 10 | SQLite and MongoDB, one database per service [10] | SQLite: K1, E1, E5 (event outbox), E6; MongoDB: K3 (endpoints, deliveries, attempt log) | two-services.md 2.1 |
| 11 | Rate limit on the public API [2] | E2 | 20 x 200, 5 x 429 on one api process (E2) |
| 12 | SSRF control on webhook URLs (new row; ADR-0035) | K3 | 16 of 16 refused (sec-hardening.md 2.3) |
| 13 | In-process cache with single-flight [9] | E2 | 1 call for 100 callers (E2) |
| 14 | CI, compose, agent files [12] | K6 | `ci.yml` ran on GitHub for PR #1 and PR #4 and all 5 jobs passed; ADR-0037 proposed |
| 15 | Example removal (new) | K7 | WEAK: the README steps were run once by hand with E1 (2026-12-24); no CI job |

Not built: the inbound half of 8 (E6). 4 and 5 are shown by core (`relay-outbox-events`, `fan-out-event`). Weak: 3, 14, 15.

The earlier list also counted argon2id passwords and the TOTP replay fix under auth. They stay in K1.

## 6. External API (E2)

Pick (owner, 2026-12-20, impact file C3): OpenHolidays API. Nager.Date was rejected because its terms allow only private or non-profit use (section 6.1).
- Call: `GET https://openholidaysapi.org/PublicHolidays?countryIsoCode={country}&languageIsoCode=EN&validFrom={year}-01-01&validTo={year}-12-31`. Keyless. On 2026-12-20: `DE` 2027 answered 200, 5,955 B, 0.71 s, 20 entries, 9 of them `nationwide: true`; `TH` 2027 answered 200 with `[]`. `HOLIDAY_COUNTRY` defaults to `DE` (owner pick).
- Coverage: an empty list does not say whether the country is covered. api logs a warning on an empty list, and `.env.example` links the list of covered countries (36 on 2026-12-24, no `TH`).
- Entry shape: `{id, startDate, endDate, type, name: [{language, text}], regionalScope, temporalScope, nationwide}`. The client keeps entries with `nationwide: true` only, so the hint does not show a regional holiday to every user. A subdivision setting is not built (YAGNI). The call asks for `EN` only, so the client takes the first `name`.
- Licence: the data repo `openpotato/openholidaysapi.data` is ODbL-1.0; the API server code `openpotato/openholidaysapi` is AGPL-3.0, which matters only to someone who self-hosts it (GitHub API, 2026-12-20). No API terms page or published rate limit was found. Confidence: medium; the owner accepted the pick on the data licence.
- Attribution, required: showing holidays in the web UI is "Publicly Use a Produced Work" under ODbL 4.3: "You must include a notice associated with the Produced Work reasonably calculated to make any Person that uses, views, accesses, interacts with, or is otherwise exposed to the Produced Work aware that Content was obtained from the Database ... and that it is available under this License." Its example notice: "Contains information from DATABASE NAME, which is made available here under the Open Database License (ODbL)." (https://opendatacommons.org/licenses/odbl/1-0/, section 4.3, fetched 2026-12-20). The hint shows "Contains information from OpenHolidays API, which is made available here under the Open Database License (ODbL)." with links to https://www.openholidaysapi.org and the licence text. The example README repeats it.
- Cache: in the api process, one entry per year (2000 to 2100), fresh for 24 h. An older list is served at once with `stale: true` while one refresh runs. Holidays change rarely, so an old list is safe. Design call, not measured.
- Resilience (ADR-0017): timeout 2 s per attempt, 3 attempts, one upstream call for all waiting requests. After a failure there is no new call for 30 s: callers get the old list, or 503 when there is none.
- Response: `{country, year, holidays: [{startDate, endDate, name}], notice, fetchedAt, stale}`.
- Tests never call the real API. The api tests use a fake upstream, the browser tests a fake api answer.

### 6.1 Rejected: Nager.Date v4

`US/2027` answered 200, 3,036 B, 0.49 s and `TH/2027` 204 on 2026-12-20. Terms (https://nagerholidays.com/legal/termsofservice, fetched 2026-12-20): "The Web API can be used for private or non-profit projects. For commercial purposes we require active sponsorship." A boilerplate is forked into commercial projects, so the owner rejected it.

## 7. Entities

Rules:
- No service opens another's database (ADR-0025, kept in ADR-0041).
- `ownerId` in events is api's user id, stored as a plain string with no foreign key. Identity comes from api through the internal token (ADR-0031).
- Example models live in `prisma/schema/examples/*.prisma` so removal deletes them with the folder.

### 7.1 api (SQLite, Prisma 7)

Better Auth tables (`user`, `session`, `account`, `verification`, `twoFactor`, `apikey`, OAuth client and token tables) come from the Better Auth schema and are core.

```mermaid
erDiagram
  USER ||--o{ TASK : owns
  USER ||--o{ TRIAGE_ITEM : owns
  PROCESSED_WEBHOOK ||--o| TRIAGE_ITEM : records
  TASK ||--o{ OUTBOX_EVENT : "task.completed and task.reminder"
  USER {
    string id PK
    string email
    boolean twoFactorEnabled
  }
  TASK {
    string id PK "example E1"
    string ownerId "user id, no FK"
    string title "1 to 200 chars"
    string status "todo, doing, done"
    datetime dueAt
    datetime completedAt
    datetime remindedDueAt "example E3"
    datetime createdAt
    datetime updatedAt
  }
  OUTBOX_EVENT {
    string id PK "core"
    string eventId "UUID, unique, BullMQ job id"
    string eventType "for example task.completed"
    string eventKey "unique"
    string ownerId
    string payload "JSON text"
    string status "pending, handed_off"
    int attempts
    datetime lockedUntil
    datetime createdAt
    datetime handedOffAt
  }
  PROCESSED_WEBHOOK {
    string webhookId PK "webhook-id header (core)"
    string sender
    datetime receivedAt
  }
  TRIAGE_ITEM {
    string id PK "example E6"
    string ownerId FK
    string webhookId FK "unique"
    string externalId "issue id at the tracker"
    string title "1 to 200 chars"
    string url "link back to the issue"
    string state "open, accepted, dismissed"
    string taskId "set on accept"
    datetime receivedAt
  }
```

- `Task`: index (`ownerId`, `createdAt`) for the list, newest first. At most 500 per user (design call).
- `OutboxEvent` is core: one row per event, not per endpoint, because api cannot read the endpoints (they are in events). The relay marks a row `handed_off` and deletes handed-off rows after 7 days (design call, not measured). The `OUTBOX_EVENT` link to `TASK` is logical only; the table has no foreign key, so other producers can use it.
- `ProcessedWebhook` is core. `TriageItem` is the example side effect, inserted in the same transaction. A duplicate `webhookId` answers 200 with no new row.
- The tracker stub sends to one configured user (`TRACKER_OWNER_EMAIL`). A real tracker integration would map senders to users; out of scope.

### 7.2 events (MongoDB replica set, Prisma 6)

Everything in events is core. MongoDB keeps a real role after the examples are removed: webhook endpoints, and each delivery with its embedded attempt log (ADR-0041 compares 4 options).

```mermaid
erDiagram
  WEBHOOK_ENDPOINT ||--o{ DELIVERY : "delivered to"
  WEBHOOK_ENDPOINT {
    ObjectId id PK
    string ownerId "api user id, no FK"
    string url "https only, SSRF checked"
    string secrets "whsec values, newest first"
    string eventTypes "for example task.completed"
    boolean active
    datetime disabledAt
    datetime createdAt
  }
  DELIVERY {
    ObjectId id PK
    string webhookId "unique, stable across retries"
    string eventId "from api OutboxEvent"
    string eventType
    string eventKey "unique with endpointId"
    ObjectId endpointId FK
    string ownerId
    json payload
    string status "pending, delivered, dead"
    int attempts
    datetime nextAttemptAt
    datetime lockedUntil
    json attemptLog "array, one entry per attempt"
    datetime deliveredAt
    datetime createdAt "cleanup after DELIVERY_RETENTION_DAYS"
  }
```

- `Delivery` (`eventKey`, `endpointId`) unique. A repeated `fan-out-event` job hits `P2002` and writes nothing (two-services.md 2.5 found that a retry after commit wrote the event twice; the key stops that).
- `attemptLog` holds `{at, statusCode, error, ms}` per attempt, at most 10 entries (the retry schedule has 10 attempts). This is the free-form document part. Design call, not measured.
- `WebhookEndpoint.secrets` is stored in plain form because the relay signs with it. Encryption at rest is not designed (residual risk). At most 5 endpoints per user (design call).
- `webhook.test` writes one `Delivery` straight into events, with no api outbox row: the test is started by an api call that events serves. A test delivery gets exactly one attempt and no retry schedule: on failure it is `dead` at once and the user can test again. While one is pending, a second test is 409.

### 7.3 Redis (not a database of record)
- BullMQ queues: `fan-out-event` (core, consumed in events). `relay-deliveries` is an in-process loop in the events worker (10 senders), not a BullMQ schedule (core build step 4).
- Every timed job in api uses one queue, `api-schedules`: `relay-outbox-events` (core, every 1 s) and `remind-due-tasks` (E3, every 60 s). At boot, api lists the schedulers in this queue (`getJobSchedulers`) and removes each one that has no job in the code (`removeJobScheduler`), so a removed example leaves no scheduler in Redis. Worker concurrency is at least the number of timed jobs, so a slow scan does not delay the relay. Owner decision 2026-12-22. Prior art: Solid Queue and sidekiq-cron both remove schedules that are no longer in the config when they start.
- Delivery retention: the events worker deletes `delivered` and `dead` rows created more than `DELIVERY_RETENTION_DAYS` ago (default 30, minimum 7), at start and then once a day. `pending` rows stay. The minimum keeps the (`eventKey`, `endpointId`) dedup key longer than the fan-out job retries (about 6 days). Prior art: GitHub shows [3 days of deliveries](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/viewing-webhook-deliveries), Svix keeps [payloads 90 days](https://docs.svix.com/retention), and [OWASP ASVS 5.0 16.1.1](https://raw.githubusercontent.com/OWASP/ASVS/master/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md) asks to document how long logs are kept.
- Failed BullMQ jobs: a job that fails its last attempt is logged as `failed for good` with its name and id. The failed set is capped (`fan-out-event`: 10,000, timed jobs: 100). Alerting on failed jobs is the adopter's job ([BullMQ going to production](https://docs.bullmq.io/guide/going-to-production): "You get alerts when jobs fail, workers stop or jobs pile up").

### 7.4 Event path from api to events (option B)

The owner put tasks in api on SQLite (C2, option B). The outbox must commit in the same transaction as the task change (ADR-0033 driver, microservices.io: "store the message in the database as part of the transaction that updates the business entities"), and no container opens another's database. So the outbox moves to api, and events keeps the delivery side (ADR-0042).

Steps:
1. api writes the business change and one `OutboxEvent` row in one Prisma 7 `$transaction` on SQLite.
2. The api relay (`relay-outbox-events`, a BullMQ job scheduler in the api process, every 1 s) claims one row with `UPDATE ... SET lockedUntil = now + 5 s WHERE id = (SELECT id ... WHERE status = 'pending' AND lockedUntil < now LIMIT 1) RETURNING *` through `$queryRaw`.
3. It adds a BullMQ `fan-out-event` job with job id = `eventId` (a UUID, no `:`), then marks the row `handed_off`. A crash between the two leaves the row `pending`; after the lease it is added again with the same job id.
4. The events worker consumes `fan-out-event`: it reads the owner's active endpoints subscribed to `eventType` and inserts one `Delivery` per endpoint, one insert at a time with no transaction (owner decision 2026-12-22). A repeat hits `P2002` on (`eventKey`, `endpointId`) for that row, skips it, and goes on, so a run that stopped halfway is completed by the job retry. Basis: Idempotent Consumer (microservices.io, the processed id is kept in the entity the consumer creates) and MongoDB single-document atomicity (mongodb.com/docs/manual/core/transactions).
5. The events delivery relay (`relay-deliveries`) claims one `Delivery` with `updateMany` on `status` and `lockedUntil`, signs with `standardwebhooks`, posts, appends to `attemptLog`, and marks it delivered or schedules the next attempt.

Delivery is at least once from end to end; two layers stop duplicates before the send (BullMQ job id, then the unique key), and receivers dedup on `webhook-id`.

What the evidence covers and what it does not:

| Part | Status | Evidence |
|---|---|---|
| SQLite claim statement, 2 worker processes on one file, 200 events | tested on `node:sqlite` (WAL, `busy_timeout=5000`): 0 duplicates in 10 of 10 runs (5 runs x 2 receiver delays) | outbox-mongo.md 3.3, row "SQLite (b) claim" and line 104 |
| SQLite crash cases (kill before commit, after commit, after send before mark) | tested on `node:sqlite`, single worker | security.md 3.3, outbox-mongo.md 3.1 column "Same as SQLite" |
| Same claim through Prisma 7 with `@prisma/adapter-better-sqlite3` and `$queryRaw` | not tested | none |
| Task change plus `OutboxEvent` in one Prisma 7 `$transaction` on SQLite | not tested; only a Mongo `$transaction` was smoke-tested | two-services.md 2.1 (0029 row) |
| Concurrent writers from 2 or more api processes on one SQLite file through Prisma 7 | not tested: "concurrent writers were not tested" | two-services.md 2.5 |
| Hand-off SQLite relay to BullMQ to events fan-out | not tested | none |
| Mongo delivery claim, 2 worker processes | tested: 0 duplicates in 20 of 20 runs (2 claim variants x 2 delays x 5) | outbox-mongo.md 3.3 |

Note: the impact file (part C2) and the step-2 brief said the 2-worker claim on SQLite was not tested. outbox-mongo.md 3.3 shows it was, on `node:sqlite`. What is untested is the Prisma 7 path, the shared transaction, multi-process writes through Prisma, and the hand-off. E5 and K3 have tests for each (section 8).

## 8. Acceptance tests

Layers:
- unit = Vitest, no I/O.
- integration = Vitest + Testcontainers (`redis:7-alpine`, `mongo:8` replica set, SQLite temp file) and a fake upstream HTTP server serving fixtures.
- e2e = Playwright. CI runs it against `docker compose` (`pnpm test:e2e:compose`). For development, `pnpm test:e2e` starts api, events, web and a MongoDB container itself and skips the tests that need the compose stack.
- MCP = MCP Inspector CLI, or the official SDK client.

Performance runs (P1 in section 9) are quality-goal checks, not acceptance tests.

### K1 Account and sign-in (core)

```gherkin
Feature: Sign-in
  # Layer: integration (sec-hardening.md 4.5; 40/40 measured on the earlier demo)
  Scenario: TOTP code replay is rejected
    Given 20 users with TOTP enabled, each with two pending sign-ins
    When each user sends the same valid code to both sign-ins
    Then 20 of 20 first attempts return 200
    And 20 of 20 second attempts return 401 with code "TOTP_CODE_ALREADY_USED"

  # Layer: integration (sec-hardening.md 4.1)
  Scenario: Signed-out cookie is refused
    Given a user signs in and the test saves the session cookie
    When the user signs out and the saved cookie calls GET /v1/me at 0 s and at 5 s
    Then both calls return 401

  # Layer: integration
  Scenario: Password stored as argon2id
    When a user signs up
    Then the stored hash starts with "$argon2id$v=19$m=19456,t=2,p=1$"

  # Layer: e2e
  Scenario: Sign in with 2FA in the browser
    Given a user with TOTP enabled
    When the user signs in on /sign-in and enters a valid code
    Then / loads with no axe issue of impact "serious" or "critical"

  # Layer: e2e, CDP virtual authenticator (better-auth.md, browser suite 22/22)
  Scenario: Sign in with a passkey
    Given a user who registered a passkey on /settings/security
    When the user signs in on /sign-in with the passkey
    Then / loads and the session belongs to that user

  # Layer: integration, mock OIDC provider in compose (better-auth.md)
  Scenario: Sign in with a social account
    Given the mock OIDC provider has a user with a verified email
    When the user signs in with it
    Then a new account is created and linked, and a tampered state parameter returns an error
```

### K2 API boundary (core)

```gherkin
Feature: API boundary
  # Layer: integration (two-services.md 2.3)
  Scenario: Every private route needs a session
    When every operation in openapi.json without @Public() is called anonymously
    Then each returns 401 with no data fields in the body

  # Layer: integration
  Scenario: events is not reachable without the internal token
    When a client calls the events service directly with no token, a wrong token, or a session cookie
    Then each call returns 401
```

### K3 Webhook delivery (core)

```gherkin
Feature: Webhook delivery
  # Layer: integration (sec-hardening.md 2.3; 16/16 measured on the earlier demo)
  Scenario: SSRF targets are refused
    Given the 16 attack URLs in sec-hardening.md 2.3 (loopback, private, metadata, encoded IPs, nip.io, file:, gopher:, userinfo)
    When each is registered as an endpoint, and each is forced into a send
    Then 16 of 16 are refused at registration and at send
    And the canary listener receives 0 requests

  # Layer: integration (sec-hardening.md 2.4)
  Scenario: DNS rebinding between check and send
    Given a resolver that answers a public IP first and 127.0.0.1 after
    When a delivery is sent to that endpoint
    Then the send fails at connect time with blocked_ip and the canary receives 0 requests

  # Layer: integration (outbox-mongo.md 3.3; 0 duplicates in 20/20 measured on the earlier demo)
  Scenario: Two relays, no duplicate sends
    Given 2 events worker processes and 200 pending deliveries
    When both relays run until the outbox is empty
    Then the receiver gets 200 deliveries with 200 distinct webhook-ids, 0 duplicates

  # Layer: integration (not run before). Core has no event of its own (owner decision 2026-12-22), so the test registers a test-only event type.
  Scenario: An outbox event reaches the subscribed endpoints
    Given a test-only event type and a user with 1 endpoint subscribed to it
    When the test writes one business row and one OutboxEvent row in one db.transaction
    Then the receiver gets one signed delivery of that event
    And a forced failure of the OutboxEvent insert rolls back the business row
    And this still passes after the examples are removed

  # Layer: integration (not run before for webhook.test)
  Scenario: Test delivery is signed and verifiable
    When the user calls POST /v1/webhook-endpoints/{id}/test
    Then the receiver gets one webhook.test delivery
    And the official standardwebhooks verify on the raw body succeeds
    And the same request with one changed byte fails verify

  # Layer: integration (security.md 3.2)
  Scenario: Receiver down, then up
    Given the receiver refuses connections for the first 3 attempts
    When the relay keeps trying on a shortened schedule
    Then the 4th attempt delivers, with the same webhook-id and a new webhook-timestamp each time

  # Layer: integration
  Scenario: 410 disables the endpoint
    When the receiver answers 410
    Then the message is dead after 1 attempt and the endpoint has disabledAt set
```

Retry schedule: the Standard Webhooks example (immediately, 5 s, 5 min, 30 min, 2 h, 5 h, 10 h, 14 h, 20 h, 24 h, security.md line 31). SSRF controls per ADR-0035.

### K4 MCP auth (core)

```gherkin
Feature: MCP auth
  # Layer: integration (two-services.md 2.4, sec-hardening.md 4.2 to 4.4)
  Scenario: OAuth token checks
    When /mcp is called with no token, a tampered JWT, a session cookie only, or a token for http://evil.test/mcp
    Then each call returns 401 or invalid_target
    And with no token, WWW-Authenticate names mcp's protected resource metadata URL

  # Layer: integration (sec-hardening.md 4.2)
  Scenario: Refresh token reuse
    When the same refresh token is used twice
    Then the second use returns 400 invalid_grant

  # Layer: integration (sec-hardening.md 4.3)
  Scenario: Access token expires
    Given mcp() is set to accessTokenExpiresIn 60 for the test
    When the access token calls whoami at 30 s and at 61 s after issue
    Then the first call returns the user id and the second returns 401
    And a refresh after expiry returns a new access token that gets 200

  # Layer: integration (sec-hardening.md 4.4)
  Scenario: DCR is off
    When a client posts to the registration endpoint
    Then the response is 403 access_denied
```

### K5 API docs (core)

```gherkin
Feature: API docs
  # Layer: integration in CI (`spec:check` runs in CI since PR #1; a red run on drift was not tried there; ADR-0037 proposed)
  Scenario: Spec drift fails CI
    Given a response field is renamed in a controller and openapi.json is not regenerated
    When the spec:check task runs
    Then it exits non-zero and prints the changed path

  # Layer: integration
  Scenario: Spec is complete and clean
    When Spectral lints openapi.json and asyncapi.yaml
    Then it reports 0 errors and 0 warnings
    And every route from the live Fastify router outside /internal and /api/auth appears in openapi.json
    And openapi.json contains no /internal path

  # Layer: integration (mcp-apidocs.md 3.4: not tested in code-first tools)
  Scenario: Webhooks are documented
    Then openapi.json has a webhooks entry "webhook.test" whose schema validates a real delivered payload

  # Layer: e2e
  Scenario: Docs page loads
    When a browser opens /docs
    Then Scalar renders and lists the public and private route groups
```

### K6 Run and ship (core)

```gherkin
Feature: Run and ship
  # Layer: e2e (passed in the CI job `e2e`, PR #1)
  Scenario: Clean start
    Given a fresh clone and a copy of .env.example
    When docker compose up runs on a machine with Docker
    Then all containers report healthy within 10 minutes and / loads after sign-in

  # Layer: integration (passed in the CI job `e2e`, PR #1: `compose.spec.ts`)
  Scenario: Container restart
    When the redis container restarts
    Then GET /health on api returns 200 within 30 s, and the relay-outbox schedule resumes with no manual restart

  # Layer: integration, run as a CI step (passed in the CI job `secrets`, PR #1)
  Scenario: No secret in git
    When the secret scanner runs on the repo
    Then it reports 0 findings
```

### K7 Example removal (core)

```gherkin
Feature: Example removal
  # Layer: by hand on a copy of the repo (run with E1 on 2026-12-24, with `pnpm test:e2e:compose` on the copy)
  Scenario: The repo builds and runs with no examples
    Given a clean checkout
    When the README steps "Remove the examples" are done
    Then none of the example folders listed in 3.1 remain
    And pnpm build, pnpm typecheck, pnpm lint and pnpm test exit 0
    And docker compose up reports every container healthy within 10 minutes

  # Layer: lint (runs in `pnpm lint`)
  Scenario: Core never imports an example
    When Oxlint runs on the repo
    Then 0 files other than src/examples.ts import a path under examples/

  # Layer: by hand (run with E1 on 2026-12-24 for openapi.json; MCP Inspector not run)
  Scenario: Specs shrink with the examples
    Given the README steps "Remove the examples" are done
    When spec:generate runs
    Then openapi.json has no /v1/tasks, /v1/triage-items or /v1/public/holidays path and no task.completed or task.reminder webhook
    And MCP Inspector lists exactly the tool whoami
```

### E1 Tasks

```gherkin
Feature: Tasks
  # Layer: integration (api + SQLite temp file; run)
  Scenario: Tasks are private to their owner
    Given user A created the task "Pay rent"
    When user B calls GET /v1/tasks
    Then the list does not contain "Pay rent"
    And user B's GET, PATCH and DELETE on A's task id each return 404

  # Layer: integration (run)
  Scenario: Bad input
    When a user posts a task with an empty title, a 201-char title, status "blocked", or dueAt "tomorrow"
    Then each response is 400 and names the failing field path
    And no task row is written

  # Layer: integration (run)
  Scenario: completedAt follows the status
    Given user A has a task with status "doing"
    When user A sets status "done", then "todo"
    Then completedAt is set after the first change and null after the second
```

### E2 Holiday check

All run: `apps/api/src/examples/holidays/holidays.test.ts`, and the last one in `apps/web/e2e/examples/holidays.spec.ts`.

```gherkin
Feature: Holiday check
  # Layer: integration (fake upstream)
  Scenario: Nationwide holidays, asked for once a day
    Given the fake upstream has 2 nationwide holidays and 1 regional one
    When the 2027 list is read twice within 23 hours
    Then it has the 2 nationwide holidays and stale is false
    And the fake upstream received 1 call

  # Layer: integration (fake upstream)
  Scenario: Upstream down, cached value served
    Given the cache holds the 2027 list 26 hours old
    And the fake upstream answers 503 to every call
    When the 2027 list is read
    Then the old list is returned with stale true
    And the fake upstream received exactly 3 calls, then 0 more for 30 s

  # Layer: integration (fake upstream)
  Scenario: Cold cache under a burst
    Given the cache is empty
    When 100 callers read the 2027 list at once
    Then the fake upstream receives exactly 1 call

  # Layer: integration (fake upstream)
  Scenario: No list at all
    Given the cache is empty and the upstream fails, hangs, or sends a wrong shape
    When the 2027 list is read
    Then the answer is 503 within 9 s

  # Layer: integration (one api process)
  Scenario: A spoofed X-Forwarded-For does not bypass the limit
    Given TRUST_PROXY is not set and the limit is 20 per 10 s
    When 25 requests carry different X-Forwarded-For values
    Then 20 return 200 and 5 return 429 with Retry-After

  # Layer: integration (one api process)
  Scenario: Behind a trusted proxy each client has its own count
    Given TRUST_PROXY is the proxy address
    When 25 requests carry different X-Forwarded-For values
    Then 25 return 200

  # Layer: e2e
  Scenario: The hint and its attribution are shown
    When the user picks a holiday as the due date on /examples/tasks
    Then the holiday name and the ODbL notice are visible
    And the notice links to https://www.openholidaysapi.org and the ODbL 1.0 text
```

### E3 Due-date reminders

```gherkin
Feature: Due-date reminders
  # Layer: spike only (queue-scheduler.md 3.5 measured 30/30 with 2 worker processes; the api job has no such test)
  Scenario: Each tick runs once
    Given 2 processes with one scheduler shortened to 2 s
    When 30 ticks pass
    Then the job ran exactly 30 times in total

  # Layer: integration (run: `task-reminders.test.ts`)
  Scenario: One reminder per due date
    Given a task due in 30 minutes with no reminder raised
    When the scan runs 5 times, two of them at once
    Then exactly 1 task.reminder event exists for that task
    And an edit that keeps dueAt raises no second one

  # Layer: integration (run: `task-reminders.test.ts`)
  Scenario: A new due date gets a new reminder
    Given a task whose reminder was raised
    When the user moves dueAt to 40 minutes from now and the scan runs
    Then a second event is raised for the new dueAt

  # Layer: integration (run: `task-reminders.test.ts`)
  Scenario: Only open tasks inside the window
    Given a done task due in 30 minutes, a task with no due date, one that is overdue and one due in 61 minutes
    When the scan runs
    Then no event is raised for them

  # Layer: integration (run: `task-reminders.test.ts`)
  Scenario: A failed event write leaves the reminder for the next scan
    Given the OutboxEvent insert is forced to fail
    When the scan runs
    Then no task is marked, and the next scan raises the event

  # Layer: integration (api SQLite + Redis + events Mongo; run: `scripts/test/cross/examples/task-completed.test.ts`)
  Scenario: A task due soon writes one reminder delivery
    Given an endpoint subscribed to task.reminder and the job running on its schedule
    When the user creates a task due in 30 minutes
    Then exactly 1 delivery exists for that endpoint
```

### E4 Live task updates

```gherkin
Feature: Live task updates
  # Layer: integration (run: `live-tasks.test.ts`)
  Scenario: Changes and reminders reach the open pages of the owner only
    Given user A and user B each have a socket open
    When user A creates, edits and deletes a task, an MCP tool completes it, and the reminder scan runs
    Then A gets one event for each, and B gets none

  # Layer: integration, core (run: `live.gateway.test.ts`)
  Scenario: Handshake without a session
    When a client connects with no cookie, a signed-out session, a random bearer, or from another origin
    Then each connect fails

  # Layer: integration, core (run: `live.gateway.test.ts`)
  Scenario: A session that ended gets nothing
    Given an open socket whose session was signed out
    When an event is sent to that user
    Then the socket receives nothing and is closed

  # Layer: e2e (run: `apps/web/e2e/examples/live-tasks.spec.ts`)
  Scenario: A change in another tab appears without a reload
    Given two tabs with /examples/tasks open
    When a task is added in one
    Then it shows in the other
    And a tab that is editing a row keeps the row and the typed text until the edit ends
    And a tab that lost its connection, or whose session was replaced, catches up

  # Layer: e2e (run: `live-tasks.spec.ts`; the socket event is put in by the test, the scan is covered above)
  Scenario: Reminder appears in the open page
    Given user A has /examples/tasks open and a task due in 30 minutes
    When task.reminder arrives
    Then the reminder shows in the page
    And it goes away when the task is done
```

### E5 `task.completed` webhooks

```gherkin
Feature: task.completed webhooks
  # Layer: integration (api SQLite + Redis + events Mongo; run: `scripts/test/cross/examples/task-completed.test.ts`)
  Scenario: Completing a task writes one delivery per endpoint
    Given user A has 2 active endpoints subscribed to task.completed and 1 that is not
    When user A sets a task to status "done"
    Then exactly 1 OutboxEvent row with eventType task.completed exists in api for that task
    And after the relay and fan-out, exactly 2 deliveries with eventType task.completed exist in events
    And each delivered payload has taskId, title, completedAt and ownerId
    And it validates against the "task.completed" webhooks entry in openapi.json

  # Layer: integration (run: `tasks.test.ts`)
  Scenario: A failed outbox write rolls back the task change
    Given user A has a task with status "doing" and 1 subscribed endpoint
    When user A sets it to "done" and the OutboxEvent insert is forced to fail inside the transaction
    Then the response is 500
    And the task status is still "doing" with completedAt null
    And 0 OutboxEvent rows and 0 deliveries exist for that task

  # Layer: integration (two-services.md 2.5 regression; run: `tasks.test.ts`)
  Scenario: A retried request writes no second event
    Given the PATCH that completed the task is replayed with the same completedAt
    When the producer runs again
    Then 0 new OutboxEvent rows and 0 new deliveries are written

  # Layer: integration (run: `task-completed.test.ts`)
  Scenario: Reopen and complete again
    When a done task is set to "todo" and then "done" again
    Then each endpoint receives 2 task.completed deliveries with different webhook-ids

  # Layer: integration (core, partly run with a test event: `outbox.test.ts` fails the step between add and mark; the kill -9 did not run)
  Scenario: Relay dies between the hand-off and the mark
    Given 1 pending OutboxEvent and 2 subscribed endpoints
    When the api relay is killed with kill -9 after the fan-out-event job is added and before the row is marked handed_off
    And a fresh api process runs the relay after the lease ends
    Then the row ends handed_off
    And events holds exactly 2 deliveries for that event, and the receiver records 2 side effects

  # Layer: integration (core, partly run with a test event: `event-path.test.ts` runs the 2 relays on 200 rows, without the 500 updates)
  Scenario: Two api processes share one SQLite file
    Given 2 api processes on one SQLite file through Prisma 7 with the better-sqlite3 adapter
    And 200 pending OutboxEvent rows
    When both relays run until no row is pending while 500 task updates are sent, split between the processes
    Then each row was claimed exactly once (200 fan-out-event jobs added, 0 repeats)
    And 0 of the 500 updates fail, including 0 SQLITE_BUSY errors
```

### E6 Triage inbox

```gherkin
Feature: Triage inbox
  # Layer: integration (security.md 3.2 pattern)
  Scenario Outline: Bad deliveries leave no trace
    When tracker-stub sends an issue with <case>
    Then the response is 401 and the triage item count is unchanged
    Examples:
      | case                        |
      | a bad signature             |
      | a wrong secret              |
      | a tampered body             |
      | a timestamp now minus 301 s |

  # Layer: integration (security.md 3.2: 1 side effect for 10 concurrent, measured on the earlier demo)
  Scenario: Same webhook-id ten times at once
    When the same signed issue is sent 10 times concurrently
    Then every response is 2xx and exactly 1 triage item exists

  # Layer: integration (untested combination, DESIGN.md section 11)
  Scenario: Raw body works beside Better Auth
    Given api runs with Better Auth's bodyParser: false setup
    When a valid signed issue is sent
    Then verify succeeds on the exact bytes sent

  # Layer: e2e (not run before)
  Scenario: Accept turns an item into a task
    Given tracker-stub sent the issue "Fix login bug"
    When the user opens /examples/triage and accepts it
    Then /examples/tasks lists "Fix login bug" with status "todo" and the item state is "accepted"
```

### E7 Task tools

```gherkin
Feature: Task tools
  # Layer: MCP (Streamable HTTP; run with the official SDK client, not with Inspector itself)
  Scenario: Inspector lists and calls every task tool
    Given a valid API key for user A
    When MCP Inspector connects to /mcp and lists tools
    Then it lists whoami, list_tasks, create_task and complete_task, each with a JSON input schema
    And create_task {title: "Call bank"} then list_tasks returns the new task
    And complete_task on it makes GET /v1/tasks/{id} show status "done"

  # Layer: integration (run)
  Scenario: A task created by an agent belongs to the key's owner
    Given user A's API key
    When create_task runs with that key
    Then GET /v1/tasks as user A shows the task and user B's list does not

  # Layer: integration (run)
  Scenario: An agent cannot close another user's task
    Given user B's task id
    When complete_task runs with user A's key and that id
    Then the tool returns a not-found error and B's task is unchanged

  # Layer: integration (run)
  Scenario: Bad tool input
    When create_task is called with an empty title
    Then the SDK returns a validation error and api receives 0 calls
```

Count: 64 scenarios (the Outline counts as 1): 28 core, 36 examples. The earlier spec had 51. The extra ones are the removal tests (K7), the `webhook.test` check, the per-tool MCP checks, the two OpenHolidays checks (regional filter, attribution) and the three option-B event path checks in E5 (rollback, crash in the hand-off, two api processes). Core scenarios use only core routes, so they still pass after the examples are removed. Every number in a tasks scenario is a target until it runs; numbers labelled "measured on the earlier demo" came from weather or earthquake spikes.

## 9. Quality goals rewrite

The owner accepted F1, M4, S2 and C1 from the earlier section 7 on 2026-12-20. They still apply with `alerts` renamed to `events`. P1 and P4 depended on the weather domain and are replaced by the new proposals below. The impact file lists the edits to `quality-goals.md`.

- F1 (kept). Each service's full test suite passes on its own database: api on a SQLite file, events on a `mongo:8` replica set in Testcontainers. 0 imports of one app's Prisma client from another app.
- M4 (kept). Adding an entity to one service touches at most 4 files plus one migration on SQLite.
- S2 (kept). Session ends at sign-out (401 at 0 s and 5 s); a reused MCP refresh token returns 400 `invalid_grant`; an MCP access token returns 401 after its life.
- C1 (kept). The web client and the MCP server agree with the committed specs.
- P1 (new, proposed). `GET /v1/public/holidays?year=2027` with a warm cache at 64 connections: p99 under 50 ms on the owner's Mac. autocannon, 30 s, 5 runs, median of the p99s, throttler off for this run only. The 50 ms target carries over the old proposed number.
- P4 (new, proposed). A reminder reaches a subscribed browser within 60 s after the task enters the reminder window (scheduler every 60 s, plus push). The parts after the scan were measured at p99 19 ms on the earlier demo (two-services.md 2.5).
- M7 (new, proposed). After the README steps "Remove the examples", build, typecheck, lint and test exit 0 (K7).

## 10. Earlier owner answers (Bangkok Air Alert spec, 2026-12-20)

| # | Answer | Status now | Why |
|---|---|---|---|
| 1 | App name: Bangkok Air Alert | dropped | No demo app in this repo. The name stays reserved for the separate repo, if the owner builds it. |
| 2 | Pollutants: PM2.5, PM10, O3, NO2; SO2 and CO hidden | dropped | weather only |
| 3 | Alert trigger: edge trigger, five metrics, `gt` and `lt` | partly kept | The edge-trigger idea is kept: E3 fires one reminder per due date, not one per scan. Metrics and operators are weather only. |
| 4 | UI pages: 7 routes | replaced | New pages: `/`, `/sign-in`, `/settings/security`, `/settings/webhooks`, `/settings/api-keys` (core) and `/examples/tasks`, `/examples/triage` (examples). Same rule as before: one page per feature that has a UI. |
| 5 | RainViewer radar on the district page | dropped | weather only; its licence note moves to the separate repo |
| 6 | Air4Thai credit text | dropped | weather only |
| 7 | UI language: English labels, Thai district names next to them | partly kept | English labels kept. Thai district names dropped with the districts. |
| 8 | Partner report kinds `flood`, `smoke`, `other` | dropped | The inbound example is now tracker issues (E6). |
| - | Live push of alerts and readings (F6, owner choice) | partly kept | Per-user push kept (`user:<id>` room). Anonymous district rooms dropped: tasks are private, so no public room exists. |
| - | Quality goals F1, M4, S2, C1 rewrite | kept | section 9 |
| - | Quality goals P1, P4 rewrite | replaced | section 9 |

## 11. Owner answers and open questions

Answered 2026-12-20 (decisions.md last line; prior art in `docs/spec/domain-agnostic-impact.md` part C):
1. Where `tasks` lives: api on SQLite (option B). The owner prefers the simpler example over the Mongo transaction. Consequences: section 7.4, ADR-0041, ADR-0042.
2. MongoDB service name: `events`.
3. External API for E2: OpenHolidays API, `HOLIDAY_COUNTRY` default `DE`.
4. Inbound example name: "triage inbox", code name `triage`.
5. Stub sender: `tracker-stub`.
6. Package scope: `@repo/*`.
7. Task limits: 500 tasks per user, reminder lead 60 min, scan every 60 s.

Still open (my recommendation and its basis):
1. Accept ADR-0041 (MongoDB keeps endpoints, deliveries and the attempt log; api jobs run in the api process). Recommend yes: it is the only option compared that leaves MongoDB a real role after the examples are removed and keeps one owner per database file.
2. Accept ADR-0042 (event outbox in api SQLite, hand-off through BullMQ). Recommend yes, after the two E5 option-B scenarios pass; the parts in section 7.4 marked "not tested" are its risk.
3. Where the Bangkok district data goes for the later weather repo. It now waits in `spikes/weather-repo-seed/` (impact file, Applied section).

## 12. Could not cite, and open risks

- The 500-task cap, the 60 min reminder lead, the 60 s scan interval, the 1 s outbox relay interval, the 7-day outbox retention, the 24 h fresh holiday cache, and the per-user cap of 5 endpoints are design calls, not measured.
- Prisma multi-file schema (`prisma/schema/` folder) is assumed to work on Prisma 7 (SQLite). No spike checked it. With option B no example model is in the Mongo schema, so Prisma 6 does not need it. If it fails on Prisma 7, example models stay in the main schema and `examples:remove` must edit it.
- OpenHolidays API: no terms page and no published rate limit were found. ODbL-1.0 covers the data only. No load was sent.
- The P1 50 ms target carries over the old proposed number. No baseline exists for the holidays route.

Open risks of option B (tests in section 8, E5):
- The SQLite claim through Prisma 7 `$queryRaw` with the better-sqlite3 adapter is untested; the 0-duplicate result is from `node:sqlite`.
- A task change and its `OutboxEvent` in one Prisma 7 `$transaction` on SQLite is untested.
- Two or more api processes writing one SQLite file through Prisma 7 is untested (two-services.md 2.5: "concurrent writers were not tested"). If it fails, api runs as one instance, and the F4 goal (2 API instances) holds only for reads; Socket.IO fan-out across instances does not depend on it.
- The hand-off (api relay, BullMQ, events fan-out) is new code with no spike. A crash between `add` and the mark relies on the BullMQ job id and the unique key; the job id stops a repeat only while BullMQ still holds the job, so the unique key is the real guard.
- Closed 2026-12-21: core raises `user.created` through the api outbox (K3), so the outbox keeps a producer after the examples are removed.
- Reversed 2026-12-22 (owner): no `user.created` in core. A new user has no endpoint, so it reaches nobody, and an operator endpoint is out of scope for a boilerplate. `task.completed` (E5) shows the outbound pattern, and `webhook.test` lets a user test an endpoint. The outbox stays core with no core producer; the K3 outbox scenario uses a test-only event type.

## 13. Render check

- Both ER diagrams were rendered on 2026-12-20 with `npx -y @mermaid-js/mermaid-cli` and Playwright's Chromium headless shell 1260, the same method as DESIGN.md section 15. Each produced an SVG (61 KB and 100 KB) with no parse error. Rerendered after the option-B change on 2026-12-20, same method: 123 KB (api) and 72 KB (events), no parse error.
