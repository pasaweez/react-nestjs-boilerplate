# Step 2 run log

The owner asked on 2026-12-19 to run all Step 2 research and review the results at the end. One agent at a time (owner rule). Stop before Step 3.

Queue (one agent each, in this order):
1. data-layer: TS + Go, switch test on 3 DBs, speed benchmark.
2. framework: TS + Go, contract spike, speed benchmark.
2b. data-layer-migrations: real migration workflows on SQLite + Mongo, pure-Go SQLite (modernc) vs cgo.
3. websocket: Socket.IO TS + Go, Redis adapter, load test.
4. queue-scheduler: queue speed benchmark, scheduler correctness.
5. resilience: error handling, HTTP client, cache (correctness spikes, no speed benchmark).
6. security: webhooks, auth, validation (correctness spikes).
7. mcp-apidocs: MCP SDKs, API docs as code, drift check.
8. tooling: monorepo, frontend, testing and CI.
9. structure: project structure and agent guidance files (docs research).
10. trials: agent-friendliness and structure trials on the leading stack.
11. sources: file all source notes in the owner's notes.

Decisions made by the main session go below, one line each, with the reason.

- 2026-12-19: use nvm Node v24.20.0, because Homebrew node fails to load libllhttp. Not fixed, because a system change is not part of research.
- 2026-12-19: shared rules live in `agent-brief.md`, so each task prompt stays short and every agent gets the same rules.
- 2026-12-20: owner says SQLite is the main DB, plus Mongo, and migrations matter. Added 2b (migration spike) after framework.
- 2026-12-20: owner says the team does not use Postgres. Dropped from the matrix. The framework run already in progress keeps Postgres for its contract; that measures the framework, not the DB, so it stays valid.
- 2026-12-19 20:20: owner asked to finish as fast as possible. Remaining framework cells (gin rest, nest-fastify, fiber, adonis, fastify-cluster4) run at 3 runs x 15 s with 5 s warm-up instead of 5 x 30 s; a go-chi /health c64 check at both settings shows whether the method change moves the median. Two runs collided briefly after the switch; both were killed and one run restarted, and no partial cell was saved.
- 2026-12-19 20:20: parallel agents allowed from now on (owner wants speed), at most 4 at once. Rule: no agent runs Docker or load while a speed benchmark runs; docs-only work may run beside it. Structure research (docs only) ran beside the framework benchmark.
- Plan after the framework benchmark: run 2b migrations, 5 resilience, 6 security, 7 mcp-apidocs, 8 tooling together (correctness spikes, no speed numbers), then 3 websocket and 4 queue benchmarks one after the other with nothing beside them, then 10 trials, then 11 sources.
- 2026-12-20 night: owner went to bed and asked the main session to keep going and to follow up on what his questions point at. His questions so far: TS data layer ranking with perf, Kysely on Mongo (too much work), one library for both DBs, Prisma 6 vs 7 vs 8, MikroORM SQLite perf. Follow-ups queued from them: Prisma 6 on SQLite (in onelib), switch cost and data move SQLite to Mongo (in onelib), MikroORM fast paths and profile (mikroorm-perf), then the rest of the queue (websocket and queue benchmarks on a quiet machine, trials, sources). Morning deliverable: one summary note with charts.
- 2026-12-20: my queue brief wrongly called River Postgres-only; River supports SQLite (riversqlite). Not spiked, to save tokens; trade-off recorded in queue-scheduler.md.
- 2026-12-20: trials combined to save tokens: one matrix of 3 skeletons (Fastify feature-first, Fastify layer-first, NestJS modules) x 3 tasks x 2 runs = 18 Sonnet runs, instead of a 3-framework agent trial plus a separate 18-run structure trial. TS chosen as the trial stack because the one-library data layer requirement has no full Go option (data-layer-onelib.md). Fewer runs per cell (2, not 3) means a 1-run difference is not a signal.
- 2026-12-20: source notes capped to save tokens: file only primary sources behind a 'data favors' line or a key finding (max 40 notes) in the owner's notes; the full quote lists stay in docs/research/sources/*.md, which each vault area note points to.
- 2026-12-20, end of session before compact. Done: all library picks, Step 3 (38 of 39 ADRs accepted, 0037 proposed), spikes sec-hardening and two-services, Step 4 SPEC.md with owner answers. Open: app name (HazeBell proposed), district centroid source, quality-goals rewrite (SPEC.md section 7), literature-review doc from decisions.md, CI (ADR-0037) after a GitHub repo exists.
- 2026-12-20, app name is now Bangkok Air Alert (HazeBell dropped).
- 2026-12-20, next after compact, first task: rename the repo folder rnb-stack to nestjs-react-boilerplate and the project notes; fix paths in repo docs; reinstall spikes with absolute paths if needed; scan for secrets before going public.
- 2026-12-20, repo folder renamed to <repo>; old name kept only in history lines (decisions, run-log) and git history.
- 2026-12-21, before compact: docs done (domain-agnostic SPEC accepted, ADR-0040 accepted, ADR-0041 and 0042 proposed). Build not started. Next: owner starts the build with pstack used as its author intends (/pstack:poteto-mode with goal + done check, /architect with checkpoint, then plan, then "do it"); see poteto-help references/prompting.md and recipes.md. Open: swarm lanes per PR (pstack default 10 vs owner rule of 5); no remote, so commit locally.
- 2026-12-21, session end. All docs accepted (SPEC, ADR-0040 to 0042; only 0037 CI proposed). Build not started. Start the next session with: /pstack:poteto-mode we need the core of nestjs-react-boilerplate per docs/spec/SPEC.md, K1-K7. /architect it first with checkpoint, and answer open questions with prototypes. let me review before proceeding. no remote: commit locally, never push. max 5 check lanes per PR.
- 2026-12-22, repo renamed to <repo> (decisions.md, 2026-12-22 line).
- 2026-12-22, core K1-K7 architect checkpoint: prototypes P1-P4 in spikes/core-p1..p4, two arena candidates in spikes/core-arch, synthesis in docs/design/core-architecture.md (proposed). Main findings: Prisma 7.10.1 better-sqlite3 adapter loses acknowledged writes (prisma #30623), fixed by our own guard; user.created by SQLite trigger; OAuth client creation must be locked (clientPrivileges). Next: owner answers section 4 of core-architecture.md, then a multi-PR plan, then build step 1 (schemas catalog + db guard).
- 2026-12-22 evening: core build on local branch core-build, steps 1 to 6a committed (12cb32b..82f1897) by a build-review-fix workflow per step (sonnet build, opus review, sonnet fix). Step 6b (web app, orval, browser e2e), 7 (compose, CI) and 8 (examples:remove) not started. Owner review list: scratch/core-build/owner-review.md.
