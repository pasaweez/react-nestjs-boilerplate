---
status: accepted
date: 2026-12-20
decision-makers: owner, 2026-12-20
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

Names the owner picked on 2026-12-20 (impact file part C): the MongoDB service is `events`; tasks live in api on SQLite (service roles in ADR-0041); the external API is OpenHolidays API; the package scope is `@repo/*`; the inbound example is the triage inbox; the stub sender is `tracker-stub`.

### Consequences

* Good, because a project starts from the boilerplate and runs `pnpm examples:remove` to get a clean core
* Good, because examples run inside the same apps, so they use the real guard, config, queues and databases
* Bad, because core must load examples without importing them: one `src/examples.ts` file per app, reset by the removal script, and an Oxlint import rule
* Bad, because example models must sit in their own Prisma schema files; multi-file schema on Prisma 7 is not tested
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

2026-12-24: the owner dropped the `pnpm examples:remove` command. Removal is now a few manual steps in `README.md`. Today there is one example, and the command with its test cost 393 added lines in 25 files that every new example would have to keep up to date. About 50 repos were checked: some frontend boilerplates have such a command (Ignite, Expo, react-boilerplate, react-slingshot), and none was found in about 20 NestJS repos. The seam (`src/examples.ts`) and the Oxlint import rule stay. Look at the command again when there are enough examples that people make mistakes removing them by hand. Where this record or a later one says `examples:remove`, read "the manual steps".

Supersedes ADR-0001. Spec: `docs/spec/SPEC.md`. Impact on other docs: `docs/spec/domain-agnostic-impact.md`. Prior art for the removal step: react-boilerplate `npm run clean` (`internals/scripts/clean.js`).
