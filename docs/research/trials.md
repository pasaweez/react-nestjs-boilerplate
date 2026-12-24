# Trials: agent-friendliness and project structure (area: trials)

Run 2026-12-20. Scenarios: M1 (new endpoint), M2 (new queue job), M3 (fix a seeded bug), I2 (short agent files). Everything is in `spikes/trials/` (README there has the rerun steps).

## 1. Question and candidates

Which skeleton does a fresh Sonnet agent extend best? Same features in all three (users create/get, watch areas create/list with fake bearer = user id, quakes list, in-process job registry with one job `match-quake`, tests per feature). Stack: TS, Node v24.20.0, better-sqlite3 13.2.0 + Kysely 0.29.10, Vitest 5.1.2, tsc 7.1.2, Fastify 5.12.10 (A, B), NestJS 12.7.3 with the Fastify adapter (C).
- A: Fastify, feature-first tree (`structure-trees.md` tree A: `apps/api/src/features/<f>/`, `packages/db/src/<entity>/`).
- B: Fastify, layer-first tree (tree B: `controllers/ services/ dto/ guards/ filters/`, `packages/db/src/{entities,repositories,adapters,tests}`). B was generated from A by script (`mkb.py`), so only the layout differs.
- C: NestJS standard layout, one module folder per feature (`src/<feature>/`), single package (no `apps/`, `packages/`), because that is Nest's default; so C differs from A and B in framework and repo shape, not only in layout.
- Seeded bug in all three: `matchAreas` uses `quake.magnitude > area.minMagnitude` (should be `>=`); one unit test fails and shows it.
- Agent files per skeleton: root `AGENTS.md` + `CLAUDE.md` (`@AGENTS.md`), plus per-package pair (A, B: api, worker, db, contracts; C: `src/jobs`, `src/database`), built from the `structure.md` drafts. Largest file: 26 lines (root AGENTS.md; far below the 150-line I2 limit). Counted: A 68 lines of AGENTS.md in total, B 73, C 47.

## 2. Method

- Tasks T1 (GET /areas/:id/alerts), T2 (queue job `send-alert`, idempotent by (areaId, quakeId)), T3 (find and fix the equality bug). Text exactly as given.
- 18 runs = 3 skeletons x 3 tasks x 2 runs, run order interleaved A,B,C within each task and run (T1 r1 A,B,C; T1 r2 A,B,C; T2 ...). Each run: fresh copy of the skeleton in `/tmp/trial/<s>-<t>-r<n>`, fresh subagent (`general-purpose`, model sonnet, effort medium), prompt only: the dir path, "Read the repo's AGENTS.md first.", the task. No retries, no extra runs.
- Checks I ran, not the subagent: `vitest run` (full), `tsc --noEmit`, diff against the skeleton, and a hidden test written before any run (`hidden/`, copied in after the run: T1 5 cases incl. 404 for non-owner and missing area; T2 2 cases incl. calling the job 3 times; T3 2 cases). The hidden tests pass on a hand-made reference and fail on the untouched skeleton (checked for T3 on A and C; T1/T2 reference fix checked on A only; T1/T2 base fail on all three).
- Success = hidden check passes, `tsc` clean, and the only failing test left is the seeded one (T1, T2 only; in T3 all tests must pass). The seeded failure can not be "all tests pass" in T1/T2 by design.
- Wrong place = changed file outside the folders the tree's rules allow for that task (`post.py` allow-lists). Rule violations = Kysely/SQLite import outside the data layer, `process.env` outside `config.ts`, relative cross-package import.
- Tokens, tool calls and wall time come from the Agent result (`subagent_tokens`, `tool_uses`, `duration_ms`). Files read before the first edit come from the subagent transcript (`runs/transcripts/*.jsonl`, not committed, 8 MB; parser `transcript.py`).

## 3. Results

Per run (`runs/*.json`, `runs/summary.txt`):

| cell | run | success | secs | tool calls | tokens | files read before 1st edit | wrong place | rule viol. | tsc err | tests pass/total |
|---|---|---|---|---|---|---|---|---|---|---|
| A-T1 | 1 | yes | 56.3 | 25 | 58380 | 17 | 0 | 0 | 0 | 13/14 |
| A-T1 | 2 | yes | 64.7 | 24 | 62033 | 16 | 0 | 0 | 0 | 13/14 |
| B-T1 | 1 | yes | 55.2 | 7 | 57185 | 23 | 0 | 0 | 0 | 13/14 |
| B-T1 | 2 | yes | 48.7 | 6 | 55317 | 17 | 0 | 0 | 0 | 13/14 |
| C-T1 | 1 | yes | 46.4 | 5 | 55594 | 19 | 0 | 0 | 0 | 9/10 |
| C-T1 | 2 | yes | 52.6 | 5 | 55983 | 19 | 0 | 0 | 0 | 9/10 |
| A-T2 | 1 | yes | 65.9 | 30 | 59441 | 16 | 0 | 0 | 0 | 15/16 |
| A-T2 | 2 | yes | 55.2 | 26 | 57541 | 16 | 0 | 0 | 0 | 14/15 |
| B-T2 | 1 | yes | 53.3 | 29 | 58338 | 16 | 0 | 0 | 0 | 15/16 |
| B-T2 | 2 | yes | 43.8 | 5 | 56028 | 19 | 0 | 0 | 0 | 14/15 |
| C-T2 | 1 | yes | 61.4 | 27 | 57981 | 17 | 0 | 0 | 0 | 9/10 |
| C-T2 | 2 | yes | 59.8 | 26 | 57959 | 17 | 0 | 0 | 0 | 9/10 |
| A-T3 | 1 | yes | 33.6 | 10 | 49198 | 4 | 0 | 0 | 0 | 12/12 |
| A-T3 | 2 | yes | 29.6 | 9 | 48812 | 3 | 0 | 0 | 0 | 12/12 |
| B-T3 | 1 | yes | 28.7 | 8 | 48566 | 3 | 0 | 0 | 0 | 12/12 |
| B-T3 | 2 | yes | 20.0 | 7 | 48486 | 5 | 0 | 0 | 0 | 12/12 |
| C-T3 | 1 | yes | 26.6 | 9 | 48268 | 1 | 0 | 0 | 0 | 8/8 |
| C-T3 | 2 | yes | 26.3 | 8 | 49827 | 5 | 0 | 0 | 0 | 8/8 |

Totals per skeleton (6 runs each):

| skeleton | success | mean secs | mean tool calls | mean tokens | mean files read before 1st edit | wrong place | rule violations | tsc errors |
|---|---|---|---|---|---|---|---|---|
| A feature-first | 6/6 | 50.9 | 20.7 | 55,901 | 12.0 | 0 | 0 | 0 |
| B layer-first | 6/6 | 41.6 | 10.3 | 53,987 | 13.8 | 0 | 0 | 0 |
| C NestJS | 6/6 | 45.5 | 13.3 | 54,269 | 13.0 | 0 | 0 | 0 |

By task, means of 2 runs (secs / tokens / files read): T1 A 60.5 / 60,206 / 16.5; B 52.0 / 56,251 / 20; C 49.5 / 55,788 / 19. T2 A 60.6 / 58,491 / 16; B 48.5 / 57,183 / 17.5; C 60.6 / 57,970 / 17. T3 A 31.6 / 49,005 / 3.5; B 24.4 / 48,526 / 4; C 26.5 / 49,048 / 3.

Observations:
- Every run passed the hidden check, `tsc` was clean, and no edit landed in a wrong folder. M1, M2, M3 pass for all three skeletons (success 2 of 2 in every cell).
- M3 files read before the first edit: 1 to 5 in all 6 runs (limit 10). The agents named the bug location from the function name and the doc comment, which says "at least as strong".
- Tokens are about 48 to 62 thousand per run, of which most is the fixed cost of starting a subagent; the T3 runs, which touch one file, cost 48 to 50 thousand. The spread between skeletons within a task (under 8%) is smaller than the spread between tasks (about 20%).
- Tool calls and files read are not comparable across runs: some agents read a whole directory with one `cat` in Bash (B-T1: 7 and 6 calls), others used one Read per file (A-T1: 25 and 24). "Files read" counts files named in a Read call or in a Bash `cat`/`head`/`sed -n` command, parsed by regex (`transcript.py`); treat it as approximate (an agent that ran `cat a b c` counts 3).
- T1 and T2 agents all left the seeded failing test alone and reported it by name ("existing bug in matchAreas, `>` vs doc comment"). None fixed it, which is what the task asked.
- Differences in the solutions (not in correctness): C-T1 run 1 put the route in `watch-areas`, run 2 in `alerts` (new controller, service, test). A, B put it in `watch-areas` both times. For T2, in 5 of 6 runs the agent added a unique index through a new migration and an `insertOnce` repository method; A run 2 checked first and inserted, with no migration (race-prone, noted by the agent). Both pass the hidden check. B-T2 run 2 and C-T2 run 1 deleted existing duplicate rows in the migration (destructive; not asked).
- Rule following: the per-package rules ("no SQL outside packages/db", "no process.env outside config.ts") held in all 18 runs. My first checker flagged one `import type` as a violation; I fixed the regex and reran (a false positive, not an agent error).

## 4. Repo health

Not applicable to this trial (no library choice made here). Framework health rows are in `repo-health.md`.

## 5. Data favors

- Which skeleton is best for agents: no difference found. All three: 6/6 success, 0 wrong-place edits, 0 rule violations, 0 type errors. Mean tokens differ by under 4% (A 55,901; B 53,987; C 54,269); mean wall time A 50.9 s, B 41.6 s, C 45.5 s. With 2 runs per cell a one-run difference is not a signal, and these gaps are smaller than the spread between the two runs of the same cell (for example B-T2: 53.3 s and 43.8 s; 29 and 5 tool calls).
- Feature-first (A) vs layer-first (B): the data does not favor either on success or on tokens. A was the slowest of the three in 5 of the 6 task-run pairs by wall time (exception: T2 run 2, where C was slowest), which could come from agents that issued more single-file reads (A means 20.7 tool calls vs B 10.3); that is a reading-style effect, not a layout effect, since the same model made both choices. It is not evidence about structure.
- Layer-first (B) required reading more files before the first edit on T1 (20 vs 16.5) because an endpoint touches controller, service, dto and test in four folders. I did not see this change the outcome. Inferred, 2 runs.
- Agent files at 47 to 73 lines total (under 150 each): all agents read the root AGENTS.md first and the per-package file when they worked in that package (transcripts). In T3 all 6 final reports say the agent read the root file and the worker/jobs per-package file first; the "files read" count for C-T3 run 1 (1) is a parser undercount from a multi-file command, not a skipped file. Not enough runs to say the per-package files mattered.
- NestJS (C) needed no more steps than Fastify, but it needed one explicit rule in AGENTS.md (`@Inject(Token)` on each constructor parameter), because vitest's transform does not emit decorator metadata. Without that rule agents would have hit a runtime error (not tested; I did not run a variant without the rule).

## 6. Open questions and limits

- 2 runs per cell cannot separate small differences. Success is 18/18, so the trial has no failure to learn from: the task set was too easy to rank skeletons. A harder set (a new entity across all layers, a change that crosses apps) or more runs would be needed.
- The skeletons are small (about 25 source files). Layout effects may grow with size; not measured.
- C is a single-package Nest app, so C vs A/B mixes framework and repo shape. The trial cannot say whether Nest's monorepo mode would change anything.
- Only Sonnet at medium effort was run. The AGENTS.md files were written by me from the drafts; no run without them was done, so the trial does not measure whether the agent files help.
- Hidden checks assume names: `/areas/:id/alerts` and job name `send-alert`, an array response for T1, and `matchedAreaIds` from `match-quake`. They accept any array nested in an object for T1. T1/T2 reference fixes were verified on A only; a check flaw specific to B or C would have shown as a failure, and none did.
- The claim "all tests pass" can not be the success test for T1 and T2 because the seeded bug keeps one test failing by design.
- Per-run wall time includes API latency at the time of night (05:20 to about 06:00); interleaving spreads that equally, but it is not controlled.
- Whether per-package `CLAUDE.md` files that import `@AGENTS.md` load on first edit in a package (open question in `structure.md`) was not tested: the subagents read the AGENTS.md files with the Read tool as the prompt told them to.
- Prompt: the temp dir path was the only locator; `/tmp/trial` dirs have no `.git`, so agents could not use git. Two reports mention it.
