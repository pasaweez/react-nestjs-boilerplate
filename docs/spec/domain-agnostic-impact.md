# Impact of the domain-agnostic decision on the other docs

Written 2026-12-20. Status: applied 2026-12-20 with the owner's picks (see "Applied 2026-12-20" at the end). The text of parts A to D is the plan as written before the picks; where a pick changed an edit, the Applied section says so. Input: the owner decisions of 2026-12-20 (last three lines of `docs/research/decisions.md`) and the rewritten `docs/spec/SPEC.md`.

Parts:
- A. Every doc that must change, with the exact change.
- B. ADR review: the superseding ADR-0040 (draft), and each accepted ADR whose reasoning used the weather domain.
- C. New names and picks, each compared with 3 or more prior-art options. Every item in C is "owner decides".

Names used below assume the picks in C: the MongoDB service is `events` (C1), tasks live in `events` (C2), the external API is Nager.Date (C3), the package scope is `@repo/*` (C4), the inbound example is the triage inbox (C5), the stub is `tracker-stub` (C6). If the owner picks differently, swap the name; the list of edits stays the same.

## A. Doc changes

### A1. `docs/design/DESIGN.md`

- Header (line 3): add "Domain-agnostic since 2026-12-20 (ADR-0040). Examples spec: `docs/spec/SPEC.md`."
- Section 1: add a bullet: "The weather demo was removed on 2026-12-20. Feature examples now live under `examples/` folders in the apps (ADR-0040)."
- Section 2 (C4 context): retitle "system context". Replace the "Bangkok user" person with "User"; delete `meteo`, `air4thai`, `rain`; add `System_Ext(holidays, "Nager.Date", "Keyless public holiday API (example E2)")`; rename `partner` to "Issue tracker (stub, example E6)"; rename the system element id (today a personal name) to `app` and its label to "react-nestjs-boilerplate". Delete the two bullets under the diagram about plan.md 22 and RainViewer; add one bullet with the Nager.Date terms quote from SPEC.md section 6.
- Section 3 (C4 containers): rename `alerts` to `events` with description "Webhook endpoints, outbox, internal HTTP only; example: tasks"; worker description "BullMQ job schedulers and consumers, outbox relay"; mcp description "Core tool whoami; example tools list_tasks, create_task, complete_task"; SQLite contents "Users, sessions, API keys, processed webhook ids; example: triage items"; Mongo contents "Webhook endpoints, outbox; example: tasks"; `partner-stub` becomes `tracker-stub` with note "examples/compose.examples.yaml only"; replace `System_Ext(wx, "Weather APIs" ...)` with the holiday API; delete `Rel(worker, wx, ...)`; `Rel(api, wx, ...)` becomes "Fetches holidays on cache miss"; mcp relation label "Verifies API keys, forwards task calls". In the one-line list: rewrite the `alerts` line (its reason "alert rules and alert history are the part of the demo with free-form documents" no longer holds; use the ADR-0041 reason in part B); `partner-stub` line becomes "tracker-stub: a sender of signed `issue.created` deliveries for example E6".
- Section 4 (api components): delete `pub` ("Forecast and AQI per district") and `places`; add `holidays` (example) and `triage` (example) components; `alerts-gateway` becomes `tasks-gateway` (example); `internal` description "API-key verify (core) and task calls for mcp (example)"; `WeatherModule` / `packages/weather` becomes "resilient HTTP client factory, `packages/nest-common`". The paragraph under the diagram: alerts modules `rules`, `events`, `endpoints`, `outbox` become events modules `endpoints`, `outbox` (core) and `examples/tasks`, `examples/reminders`, `examples/task-webhooks`, `examples/live-tasks`; jobs become `relay-outbox` (core), `scan-due-tasks` and `send-reminder` (example).
- Section 5 (capability table): replace the column "Weather demo feature" with "Example or core" and each row with the mapping in SPEC.md section 5 (15 rows).
- Section 6 (main flows): replace "Scheduled pull" with "Reminder scan" (SPEC E3); delete "Rule location"; "Rule evaluation" becomes "Task completed" (task update and outbox rows in one `$transaction`, SPEC E5); "Live push" text says `task.changed` and `task.reminder`; "Inbound webhook" side effect is "the triage item"; "Public read" names `GET /v1/public/holidays`; MCP flows unchanged.
- Section 7 (folder tree): `alerts/` becomes `events/` with `src/<feature>/` = `endpoints/`, `outbox/`; add `src/examples/`, `src/examples.ts`, `prisma/schema/examples/` to api and events; add `src/examples/` and `src/routes/examples/` to web; add `src/examples/` and `src/examples.ts` to mcp; add `packages/schemas/src/examples/`; replace `partner-stub/` with a root `examples/` holding `tracker-stub/` and `compose.examples.yaml`; delete `packages/weather/`; `nest-common/` gains "resilient HTTP client factory". Root `package.json` line gains "`examples:remove`".
- Section 7, "Where new code goes": rule 4 path becomes `apps/events/src/jobs/<job>/` for core jobs and `apps/events/src/examples/<example>/` for example jobs; rule 5 becomes "New external API: add a client in the feature folder, built with the `nest-common` client factory (timeout, attempts, breaker)"; add rule 11: "Example code goes only under an `examples/` folder and is registered only in `src/examples.ts`. Core code never imports from `examples/`."
- Section 9 (repository sketch): the `places` sketch becomes a `tasks` sketch (`TASKS_REPOSITORY`, `listByOwner`, `create`) in `apps/events/src/examples/tasks/`; the import `from '<current scope>/schemas'` becomes `from '@repo/schemas'` (C4). The current scope string appears 2 times in DESIGN.md (sections 9 sketch and the bullet "Interfaces return the zod-inferred types").
- Section 10 (API table): Socket.IO row "room `user:<id>` only" stays; Inbound webhooks row `/webhooks/<sender>` caller "partner" becomes "issue tracker (example)"; Internal row "all of alerts" becomes "all of events".
- Section 11 (threats): Public REST row "SSRF through the weather calls" becomes "SSRF through the holiday call: base URL fixed in `config.ts`; user input is only a zod-bounded year". Other rows keep their evidence; add to the Webhooks table one row "E | Example code reaches core | Oxlint import rule, K7 tests | not run before | a new example that edits core files outside `examples/`".
- Section 12: its counts (24 accepted, 15 proposed) are already older than the ADR index. Replace them with the index counts after A5: 36 accepted, 2 superseded (0001, 0025), 3 proposed (0037, 0040, 0041).
- Section 13: mark item 1 (service split), 12 (rule location) and 16 (quality goals) "reopened by ADR-0040; see ADR-0041 and SPEC.md section 9". Item 7 (live push) and item 8 (outbox in alerts) stay with `alerts` renamed.

### A2. `CONTEXT.md`

Rewrite it as the language of the examples. Title: "Tasks (examples)". First paragraph: "The domain language of the boilerplate's examples. All examples use one resource, Task. Core terms (User, Session, API Key, Webhook Endpoint, Delivery, Attempt) are used by every project built on the boilerplate. Spec: `docs/spec/SPEC.md`."
- Delete: District, Place, Station, Metric, Reading, Measured, Model, Stale, Source, Attribution, Partner Report, Alert Rule, Alert Event, and the first, second and third flagged ambiguities.
- Keep with edits: Webhook Endpoint ("receives events it subscribes to, for example `task.completed`"); Delivery (outbound carries one event to one endpoint; inbound carries one tracker issue); Attempt (unchanged).
- Add: Task (title, status, due date, owner; _Avoid_: todo, item, ticket, issue), Status (`todo`, `doing`, `done`; _Avoid_: state, stage), Due Date (`dueAt`; _Avoid_: deadline), Reminder (one per due date; _Avoid_: notification, alert), Triage Item (_Avoid_: issue, suggestion; _Relations_: arrives as one inbound Delivery; becomes at most one Task), Event (a named change such as `task.completed`, sent as Deliveries; _Ambiguous_: Socket.IO also calls its messages events, so say "socket event" for those), Example (code under an `examples/` folder that `pnpm examples:remove` deletes), Core (everything else).
- New flagged ambiguity: "issue" means a tracker item before triage; inside the app it is a Triage Item, then a Task.

### A3. `docs/design/quality-goals.md`

- Line 7: "The demo app is Quake Watch (USGS earthquake feed)." becomes "Capabilities are shown by examples on one resource, `tasks` (`docs/spec/SPEC.md`)."
- M6: "(web, api, worker, mcp, contracts)" becomes "(web, api, events, mcp, schemas, nest-common)".
- M7: add the new goal from SPEC.md section 9.
- F1: "alerts" becomes "events".
- F3: "the demo works" becomes "the examples work".
- R1: "The USGS feed" becomes "The holiday API (example E2)"; "a typed `UPSTREAM_TIMEOUT` error" becomes "503 `UPSTREAM_UNAVAILABLE`" to match SPEC.md section 6.
- P1 and P4: replace with the proposals in SPEC.md section 9; mark "proposed 2026-12-20, replaces the weather wording the owner accepted the same day".
- FS1: "at least one Quake Watch feature" becomes "at least one example or core feature".
- Status line: add "Rewritten 2026-12-20 for the domain-agnostic decision (ADR-0040)."

### A4. `docs/WHY.md`

- Line 7: "A NestJS + React monorepo with a demo app, Bangkok Air Alert: …" becomes "A domain-agnostic NestJS + React monorepo. Each capability is shown by a small example on one resource, `tasks`, that `pnpm examples:remove` deletes (`docs/spec/SPEC.md`)."
- Line 8: "The demo uses each of 12 capabilities once" becomes "The examples use each capability once"; keep the list.
- Line 212: "the demo" stays (it is the report's phrase about load); add "(the weather demo)" after it.
- Line 251: "(Open-Meteo, Air4Thai)" becomes "(the examples call a public holiday API)".
- Line 280: "in the alerts service (MongoDB)" becomes "in the events service (MongoDB)".
- Lines 359 to 362: "alerts" becomes "events"; the pick sentence keeps the owner reason.
- Line 368 ("Spikes used an earlier demo"): add "A later demo (Bangkok weather) was also removed on 2026-12-20. Neither changes what the spikes measured."

### A5. `docs/adr/` files

- `0001-bangkok-weather-app-as-the-demo.md`: front matter `status: superseded by ADR-0040`. Body unchanged (MADR keeps history).
- New `0040-domain-agnostic-boilerplate-with-removable-examples.md`: text in part B1.
- New `0041-service-roles-api-on-sqlite-events-on-mongodb.md`: summary in part B2; it supersedes 0025.
- `0025`: `status: superseded by ADR-0041`.
- `0017`, `0018`, `0019`, `0026`, `0029`, `0031`, `0032`, `0033`, `0009`: wording edits listed in part B2. Their decisions do not change.
- `0034`: the scope `<current scope>/schemas` becomes `@repo/schemas` if C4 is accepted.
- The personal name in `decision-makers` (14 files: 0025 to 0039 except 0037, value "owner (<name>), 2026-12-20"): change to "the owner", the value 0001 to 0024 already use. 0037 has its own proposed wording and no name. Do not write the name.
- `README.md` (ADR index): row 0001 status `superseded by 0040`; row 0025 status `superseded by 0041`; add rows 0040 and 0041 (`proposed`); count line becomes "Count: 36 accepted, 2 superseded, 3 proposed." (today: 38 accepted, 1 proposed; 0037 stays proposed.)

### A6. `AGENTS.md`

- Line 3: "NestJS + React boilerplate with a demo app, Bangkok Air Alert." becomes "Domain-agnostic NestJS + React boilerplate. Feature examples live in `examples/` folders (`docs/spec/SPEC.md`)."
- Commands: add "- Remove all examples: `pnpm examples:remove`, then run the printed migration step."
- Where new code goes: "Queue jobs: `apps/alerts/src/jobs/<job>/`" becomes "Core queue jobs: `apps/events/src/jobs/<job>/`; example code: `apps/<app>/src/examples/<example>/`."
- Rules: add "- Core code never imports from `examples/`; only `src/examples.ts` does."
- Gotchas: "`apps/alerts` Prisma 6" becomes "`apps/events` Prisma 6".

### A7. `README.md`

- Line 3: add "Domain-agnostic: every feature has a small example on a `tasks` resource, and `pnpm examples:remove` deletes them all."
- Line 10: "Demo app spec (Bangkok Air Alert): `docs/spec/SPEC.md`" becomes "Examples spec: `docs/spec/SPEC.md`".
- Add one line: "The holiday example calls Nager.Date, whose terms allow private or non-profit use only."

### A8. `packages/schemas/data/`

- Delete `bangkok-districts.json` and `ATTRIBUTION.md` from this repo. They belong to the weather app.
- Before deleting, copy both files to the place the weather repo will start from (the owner picks where). The CC BY-IGO licence needs the credit and the "Changes made" text to travel with the JSON, so move both files together.
- The folder `packages/schemas/data/` is then empty and is removed.

### A9. `docs/spec/sources.md`

- Title line: "Fetched 2026-12-20 for `docs/spec/SPEC.md`" stays; add "Sections 2 and 3 served the earlier weather spec and are kept as history."
- Mark sections 2.1 to 2.5 and 3.1 to 3.2 with "(weather spec, superseded 2026-12-20)". Do not delete them: the decisions log cites them.
- Add section 5, "Examples spec sources (2026-12-20)":
  - 5.1 Nager.Date terms: URL `https://nagerholidays.com/legal/termsofservice`, quotes "The Web API can be used for private or non-profit projects. For commercial purposes we require active sponsorship." and "It is not allowed to use the holiday information to publish or operate your own holiday portal."; API page quote "No Rate Limits Unlimited queries"; calls `US/2027` 200 3,036 B 0.49 s and `TH/2027` 204.
  - 5.2 OpenHolidays API: `GET https://openholidaysapi.org/Countries` 200, 6,055 B, 0.88 s, 36 countries, no TH; data repo licence ODbL-1.0 (GitHub API).
  - 5.3 JSONPlaceholder: `GET /todos/1` 200, 83 B; site text "Free for everyone, and it stays that way. No signup, no API key."; repo licence MIT.
  - 5.4 worldtimeapi.org: no response (curl status 000) on 2026-12-20.
  - 5.5 GitHub REST API: unauthenticated `x-ratelimit-limit: 60`.
  - 5.6 react-boilerplate `internals/scripts/clean.js` (quote in SPEC.md 3.2).
  - 5.7 Linear docs, Triage: "Triage is an issue intake inbox for your team."
  - 5.8 Monorepo naming: Turborepo `examples/basic` package `@repo/ui`; create-t3-turbo `@acme/api`; Novu `apps/` (api, worker, ws, webhook); dotnet eShop `src/` (Catalog.API, Ordering.API, OrderProcessor, Webhooks.API); Plane `apps/` (api, live).
  - 5.9 microservices.io, Transactional outbox (quote in part C2).
- Section 4 (repo sources): add `docs/adr/0033` (outbox in the same transaction) and drop "rules carry their own location" from the 0025 entry.

### A10. Files outside the list that also change

- `docs/research/decisions.md`: one line when the owner accepts the picks in part C.
- `docs/design/step3-explainer.html`: 5 matches for weather, Bangkok, alerts or district. Either regenerate it from the new DESIGN.md or add a banner "weather demo, superseded 2026-12-20".
- `docs/research/*.md`: no change. They are dated reports of what was measured.
- Code (step 2): root `package.json` gains `examples:remove`; `.oxlintrc.json` gains the import rule; `compose.yaml` loses `partner-stub`.

## B. ADRs

### B1. Draft of ADR-0040 (MADR 4)

```markdown
---
status: proposed
date: 2026-12-20
decision-makers: the owner
---

# 0040. Domain-agnostic boilerplate with removable examples

## Context and Problem Statement

ADR-0001 made a Bangkok weather app the demo. A demo with a business domain puts domain code (districts, readings, alert rules) in the core apps, so every new project must first delete code it never needed, and the folder tree teaches weather terms instead of the patterns. How should the boilerplate show its capabilities?

## Decision Drivers

* A new project starts with no business domain in the core
* Each capability is still shown working end to end, with a test
* Examples can be deleted in one step and the build still passes
* One neutral resource with real reasons for a scheduler, a queue and webhooks

## Considered Options

* Keep the weather app as the demo (ADR-0001)
* Separate sample apps, one per feature (NestJS `sample/` style: 39 numbered apps, checked 2026-12-20)
* Examples inside the real apps under `examples/` folders, on one resource, with a removal command

## Decision Outcome

Chosen option: "Examples inside the real apps", because the owner picked it on 2026-12-20 (decisions.md). Examples use one resource, `tasks` (title, status, due date, owner), because a due date gives the scheduler, the queue and the outbound webhook a real reason (compared with NestJS cats, TodoMVC todos, Prisma posts and RealWorld articles, decisions.md). Core modules (auth, users, API keys, guard, config, webhook delivery, MCP auth) stay outside `examples/`.

### Consequences

* Good, because a project starts from the boilerplate and runs `pnpm examples:remove` to get a clean core
* Good, because examples run inside the same apps, so they use the real guard, config, queues and databases
* Bad, because core must load examples without importing them: one `src/examples.ts` file per app, reset by the removal script, and an Oxlint import rule
* Bad, because example models must sit in their own Prisma schema files; multi-file schema on Prisma 6 is not tested
* Bad, because the weather spikes' numbers now support the tasks examples only as "same mechanism", not as measured runs
* Neutral, because the Bangkok weather app may become its own repo later

### Confirmation

SPEC.md K7: after `pnpm examples:remove`, build, typecheck, lint, test and `docker compose up` pass; Oxlint finds 0 core imports of `examples/`.

## Pros and Cons of the Options

### Weather app as the demo

* Good, because a real app that a person would use
* Bad, because domain code sits in core, and the free data sources are non-commercial

### One sample app per feature

* Good, because each sample is small and isolated
* Bad, because samples do not run inside the real apps, so they skip the real guard and config; the owner chose against it

### Examples inside the apps

* Good, because removal is one command, and the examples exercise core
* Bad, because the removal script and the import rule are new code

## More Information

Supersedes ADR-0001. Spec: `docs/spec/SPEC.md`. Impact on other docs: `docs/spec/domain-agnostic-impact.md`. Prior art for the removal step: react-boilerplate `npm run clean` (`internals/scripts/clean.js`).
```

### B2. Accepted ADRs whose reasoning used the weather domain

| ADR | What depended on weather | Does the decision still hold? | Proposed change |
|---|---|---|---|
| 0001 Bangkok weather app as the demo | all of it | no | superseded by 0040 |
| 0025 Service split: api on SQLite, alerts on MongoDB | Chosen because "alert rules and history are the free-form documents in the demo"; consequence "places live in api, so each rule document carries its own location" | The split holds; the reason does not | New ADR-0041 "Service roles: api on SQLite, events on MongoDB" (proposed). Drivers kept (show both databases; no container opens another's database; outbox on the tested path). Outcome: api keeps auth, users, API keys and inbound dedup on SQLite (Better Auth 37/37 on Prisma 7); events keeps webhook endpoints, outbox and relay on Mongo (0 duplicates in 30/30, outbox-mongo.md 3.3); the tasks example lives in events so a task change and its outbox rows commit in one transaction (C2). Drop the "rule location" consequence. 0025 becomes "superseded by ADR-0041". |
| 0017 @nestjs/http-client with breaker and single-flight | Context "Calls to the weather APIs"; the client lived in `packages/weather` | yes | Edit Context to "Calls to external APIs need timeout, retry, breaker and cache." Add under More Information: "2026-12-20: the client factory moved to `packages/nest-common` (ADR-0040); the decision is unchanged." |
| 0026 Worker is a second entry point of the alerts app | Context lists "pull weather, evaluate rules" | yes: jobs still read and write the Mongo service's data | Rename alerts to events in title and body (keep the file name, add a More Information line); jobs become "relay outbox (core), scan due tasks and send reminder (example)". |
| 0032 Live push through a BullMQ queue consumed by api | Context "The worker creates alert events"; Confirmation "an alert reaches a browser" | yes | Context "The worker creates changes and reminders; clients are connected to api." Confirmation "a `task.changed` event reaches a browser on a different api instance". |
| 0033 Outbox in alerts (MongoDB), relay in the worker entry | Driver "Same transaction as the alert event" | yes, if C2 keeps tasks in Mongo | Driver becomes "Same transaction as the change that raises the event (for example a task completed)". Rename alerts to events. If the owner picks C2 option B (tasks in SQLite), this ADR is superseded instead: the outbox must move to SQLite. |
| 0018 Standard Webhooks with outbox and receiver | Context "come in from a partner" | yes | "come in from another system (example: an issue tracker)". |
| 0031 api is the only gateway | "api forwards to alerts" | yes | Rename alerts to events. |
| 0019, 0029 | Name `alerts` only | yes | Rename alerts to events. |
| 0009 BullMQ | "The demo needs a message-driven worker" | yes | "The examples and core need …". |
| 0036 Throttler for the public API | none; the public route changes from districts to holidays | yes | No edit. Its Confirmation (S5 load test with 2 instances) now runs on `GET /v1/public/holidays`. |
| 0024 MCP SDK | Evidence "rejected lat=200" came from a weather-shaped tool | yes | No edit; the evidence is about input validation, not the domain. |
| 0028 Folder tree and placement rules | Tree had weather modules (DESIGN.md section 7) | yes, with a new rule | Add under More Information: "2026-12-20: examples live under `examples/` folders and register only in `src/examples.ts` (ADR-0040)." |
| 0034 Shared zod schemas | Package scope contains a personal name | yes | Scope rename only (C4). |
| 0002 to 0008, 0010 to 0016, 0020 to 0023, 0027, 0030, 0035, 0037 to 0039 | none found (grep for weather, Bangkok, district, alert, forecast, partner, places, reading on 2026-12-20) | yes | No edit, except the decision-makers value in 0027, 0030, 0035, 0038, 0039 (A5). |

## C. New names and picks (all "owner decides")

### C1. Name of the MongoDB service (today `alerts`)

Criteria:
1. Stays true after `pnpm examples:remove` (what is left: webhook endpoints, outbox, relay, worker entry, job schedulers).
2. Does not clash with a name already in the repo (`api`, `worker` entry, "core", Socket.IO events).
3. Matches how mature multi-service repos name such a service.
4. One lower-case word.

Prior art (folder listings with `gh api`, 2026-12-20):
- Novu `apps/`: api, dashboard, webhook, worker, ws, and others. Named by technical role.
- dotnet eShop `src/`: Catalog.API, Ordering.API, OrderProcessor, Webhooks.API. Named by bounded context.
- Plane `apps/`: api, live, web, admin, proxy, space. Named by role.
- Twenty: one `twenty-server` package with a `queue-worker` entry (`worker:prod` script). Same image, second entry, like ADR-0026.

| Option | 1 true after removal | 2 no clash | 3 prior art | 4 one word | Note |
|---|---|---|---|---|---|
| `tasks` | no: no tasks after removal | yes | eShop style | yes | names the example, not the service |
| `worker` | partly: it also serves HTTP | no: the worker entry is already called worker | Novu, Twenty | yes | two things named worker |
| `events` | yes: what remains is event delivery and jobs | partly: Socket.IO "events"; CONTEXT.md would say "socket event" | eShop `Webhooks.API`, Novu `webhook` | yes | |
| `backend` | yes | no: api is also backend | none of the four | yes | says nothing |
| `jobs` | partly: endpoints and outbox are not jobs | no clash | none of the four | yes | |

Pick: `events`. Owner decides. Confidence: medium; criterion 2 is a partial clash that CONTEXT.md resolves with "socket event".

### C2. Where `tasks` lives

Criteria: the outbox commits in the same transaction as the task change (ADR-0033 driver); both databases are still shown with a real role; the outbox runs on a tested path; the private REST example is simple to read.

| Option | Same transaction | Both databases shown | Tested outbox path | Simple example |
|---|---|---|---|---|
| A. tasks in events (Mongo), api forwards | yes, outbox in Mongo | yes: SQLite = auth and triage, Mongo = tasks and outbox | yes: Mongo claim 0 duplicates in 30/30 (outbox-mongo.md 3.3) | no: one gateway hop (ADR-0031) |
| B. tasks in api (SQLite), outbox moves to SQLite | yes, outbox in SQLite | weak: Mongo then holds only webhook endpoints | partly: SQLite crash cases tested (outbox-mongo.md 3.1 compares with SQLite); the 2-worker claim on SQLite was not | yes: one hop |
| C. tasks in api (SQLite), outbox stays in Mongo | no: two databases, no shared transaction | yes | the dual write the outbox exists to avoid | yes |

Prior art: "The solution is for the service that sends the message to first store the message in the database as part of the transaction that updates the business entities." (microservices.io, Transactional outbox, https://microservices.io/patterns/data/transactional-outbox.html, fetched 2026-12-20). eShop keeps an `IntegrationEventLogEF` table in each service's own database (folder seen 2026-12-20).

Pick: A. Owner decides. Confidence: high for ruling out C; medium for A over B (B is simpler to read but leaves Mongo with little to show).

### C3. External API for the HTTP client example (E2)

Criteria: free; keyless; stable (answered on 2026-12-20, maintained project); allowed for a public demo; a real reason inside the tasks domain; data that is real, not fake.

| Option | Free, keyless | Answered 2026-12-20 | Terms for a demo | Reason in tasks | Real data |
|---|---|---|---|---|---|
| Nager.Date v4 (public holidays) | yes | yes: US 200 in 0.49 s; TH 204 | "private or non-profit projects"; commercial needs sponsorship | yes: warn when a due date is a holiday | yes; 200+ countries per its README, not TH |
| OpenHolidays API | yes (no key seen in the call) | yes: 0.88 s | data ODbL-1.0; API terms not fetched | yes, same as Nager | yes, 36 countries, Europe-heavy, not TH |
| JSONPlaceholder `/todos` | yes | yes: 83 B | "Free for everyone"; MIT | weak: import fake todos | no, fake |
| worldtimeapi.org (time zone of a due date) | yes | no: no response (curl status 000) | not checked | weak | yes |
| GitHub REST API (import issues) | keyless at 60 requests per hour per IP | yes | GitHub terms; not checked | yes, but overlaps with E6 | yes |

Pick: Nager.Date v4 with `HOLIDAY_COUNTRY` default `US`. Owner decides (the default country too). Fallback for a commercial fork: OpenHolidays API, after its API terms are read. Every test uses a fake upstream, so this pick changes only the live demo. Confidence: medium; Nager's terms are a constraint the owner should accept knowingly.

### C4. Shared package scope (today the scope contains a personal name)

Criteria: neutral for any project forked from the boilerplate; marks the package as private to the monorepo; short; prior art in the tools the repo already uses.

| Option | Neutral | Prior art | Note |
|---|---|---|---|
| `@repo/*` | yes | Turborepo `examples/basic`: `@repo/ui` (checked 2026-12-20); Turborepo is ADR-0019 | no npm org of that name is needed for private packages |
| `@acme/*` | yes, but reads as a placeholder company | create-t3-turbo: `@acme/api` | forks usually rename it |
| `@react-nestjs-boilerplate/*` | yes | repo name | long in every import |
| `@app/*` | yes | common path-alias form in Nest projects (from memory) | clashes with tsconfig path aliases that use `@app/` |

Pick: `@repo/*`. Owner decides. Confidence: medium.

### C5. Name of the inbound webhook example (E6)

Criteria: a standard product term for "incoming items waiting for a decision"; short; does not clash with existing terms.

| Option | Source | Fit |
|---|---|---|
| Triage inbox | Linear docs, Triage: "Triage is an issue intake inbox for your team." and "review, update, and prioritize issues before they are added to your team's workflow" (linear.app/docs/triage, fetched 2026-12-20) | exact match: items arrive from an integration and wait for accept or dismiss |
| Inbox | Todoist (help page fetched 2026-12-20 but the text did not load; from memory) | broader: Todoist's inbox holds the user's own new tasks |
| Intake | Linear sidebar group name "Intake" (same page) | less known outside Linear |
| Imports | general word | suggests a one-off bulk import, not a stream |

Pick: "triage inbox", code name `triage`. Owner decides. Confidence: medium (one fetched source).

### C6. Name of the stub sender (today `partner-stub`)

Criteria: says what it imitates; ends in `-stub` like the current name; one hyphenated word.

| Option | Fit |
|---|---|
| `partner-stub` (keep) | "partner" belonged to the weather story (partner group reports) |
| `tracker-stub` | imitates an issue tracker, matching E6 |
| `sender-stub` | true but says nothing about the payload |
| `github-stub` | names a real vendor whose signature format (`X-Hub-Signature-256`) differs from Standard Webhooks, so it would mislead |

Pick: `tracker-stub`. Owner decides. Confidence: low stakes, no external source needed beyond the E6 term.

## D. Open risks found while writing

- Prisma multi-file schema on Prisma 6 is not checked. If it does not work, `examples:remove` must edit `schema.prisma` instead of deleting a folder.
- The removal script resets `src/examples.ts` files and leaves a SQLite migration to the user. A CI job (SPEC K7) is the only guard; it has not run.
- 14 ADR files carry a personal name in `decision-makers`, and the package scope carries one too. These must change before the public repo starts (decisions.md: fresh history).

## Applied 2026-12-20

Owner picks (decisions.md last line): C1 `events`; C2 option B (tasks in api on SQLite), not pick A; C3 OpenHolidays API, default country `DE`, not Nager.Date; C4 `@repo/*`; C5, C6 and the task limits as picked above.

Changed:
- `docs/spec/SPEC.md`: header; 3.1 core lists (event outbox in api; events has no example); E1, E3, E4, E5 moved to api; E2 and section 6 rewritten for OpenHolidays API (coverage through `/Countries`, nationwide filter, ODbL 4.3 notice), Nager.Date kept as 6.1 "rejected"; 7.1 and 7.2 ER diagrams redrawn (Task and OutboxEvent in api; WebhookEndpoint and Delivery with attempt log in events); new 7.4 event path with a tested and untested table; E2 and E5 tests rewritten, 5 new scenarios (61 in total: 28 core, 33 examples); BullMQ job ids use `-`, not `:` (two-services.md 2.5); sections 11 and 12 (answers, open risks). Both ER diagrams rerendered with no parse error.
- `docs/design/DESIGN.md` (A1, adapted to option B): header, sections 1 to 7, 9 to 13, 15. Containers and components put tasks, the event outbox and the api jobs in api; events keeps endpoints and deliveries. All 3 C4 diagrams rerendered with no parse error.
- `CONTEXT.md` (A2), `docs/design/quality-goals.md` (A3), `docs/WHY.md` (A4, plus the outbox and service-split lines updated for option B), `AGENTS.md` (A6), `README.md` (A7, with the ODbL notice instead of the Nager.Date line), `docs/spec/sources.md` (A9, plus 5.10 ODbL 4.3 and the 5.2 DE call), `docs/design/step3-explainer.html` (A10: banner, not regenerated).
- ADRs (A5, B): new 0040 (accepted, supersedes 0001), 0041 (proposed, service roles, supersedes 0025; compares 4 MongoDB roles and 3 places for api jobs), 0042 (proposed, event outbox in api SQLite handed to events through BullMQ, supersedes 0033). Status lines: 0001, 0025, 0033 superseded. Wording edits: 0009, 0017, 0018, 0019, 0026, 0028, 0029, 0031, 0032, 0034. `decision-makers` "the owner" in the 14 files that carried the personal name. Index: 36 accepted, 3 superseded, 3 proposed (42 records), counted from the `status` lines.
- A8: `packages/schemas/data/bangkok-districts.json` and `ATTRIBUTION.md` moved together with `git mv` to `spikes/weather-repo-seed/`. The owner has not picked the weather repo's place, so they were moved, not deleted; `packages/schemas/data/` is gone.

Different from the plan above:
- C2 option B changes more than names: ADR-0033 is superseded (by 0042) instead of reworded; ADR-0026's job list now holds the core delivery jobs only; ADR-0031 and 0032 say api raises task events itself. A1 bullets that put tasks, reminders or a transaction in events were rewritten.
- Correction to C2 option B: "the 2-worker claim on SQLite was not" tested is wrong. outbox-mongo.md 3.3 row "SQLite (b) claim" gave 0 duplicates in 10 of 10 runs with 2 processes on `node:sqlite`. Untested: the claim through Prisma 7 with the better-sqlite3 adapter, the task change plus outbox row in one Prisma 7 `$transaction`, 2 or more api processes writing one SQLite file through Prisma 7, and the api-to-events hand-off. SPEC.md 7.4 and the E5 tests cover each.
- C3: OpenHolidays API returns 200 with `[]` for an uncovered country (no 204), and DE has regional entries (9 of 20 nationwide), so coverage and the nationwide filter were added.
- A5 counts: the plan expected 0040 proposed and no 0042; the result is 36 accepted, 3 superseded, 3 proposed.

Skipped:
- A10 code changes, still open: `compose.yaml` is not in the repo, so there is no `partner-stub` to remove; `package.json` and `.oxlintrc.json` were outside this task's file list; an `examples:remove` script entry would point at a script that does not exist yet. A scan of the other tracked config files (`CLAUDE.md`, `.env.example`, `package.json`, `turbo.json`, `.oxlintrc.json`, `pnpm-lock.yaml`) found no old service name, old scope or personal name.
- `docs/research/*.md`: no change, as A10 says. They still contain the old package scope with the personal name (`structure.md`, `structure-trees.md`, `two-services.md`, `tooling.md`) and the old repo name (`decisions.md`, `run-log.md`). These must not reach the public repo; the fresh-history plan (decisions.md) has to leave them out or scrub them.
