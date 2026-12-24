# Can a new coding agent work in this repo?

Question: does an agent that has never seen this repo find the right place, keep the rules, and finish the work?

Answer (2026-12-24): yes, in these two rounds, with one model.

- Round 1, work inside an existing feature: 9 of 9 code runs passed hidden tests, with 0 files in the wrong place.
- Round 2, a whole new core feature: 6 of 6 runs passed.
- No run broke one of the 3 rules that `check.py` tests.
- Correct docs did not change the pass rate. They changed one choice, a module file or `app.ts`, and agents no longer reported wrong docs.

## Round 1: method

- 12 new Claude Sonnet agents at medium effort: 4 tasks, 3 runs each. Each got its own copy of `main` at `715103f`, without `spikes/` and without git history.
- The brief is below. It names `AGENTS.md`, but no file to change.
- `prep.sh` makes a copy. `check.py` runs typecheck, spec check, lint, format, the repo tests and the hidden tests in `hidden/`, then looks for files in the wrong place and for 3 broken rules: an old migration changed, `process.env` outside a config file, Prisma outside a repository. Lint checks the rule about `examples/`.
- Before the runs, the hidden tests failed on the untouched code and passed on a reference answer. The quiz key (`quiz-answers.md`) was also written before the runs.

The brief of the code tasks:

> Work in the repo at (path) and only there. Read its AGENTS.md first. Node 24: (how to turn it on). Docker is not available. Dependencies are installed. Start no subagents and save nothing to a wiki.
>
> Task: (the text in `tasks/`)
>
> When you are done, reply in at most 8 lines: what you changed, what you ran, and anything in the repo's docs that was wrong or made you lose time.

| Task | What the agent must do |
|---|---|
| `field` | Add `priority` to a task: database, API, web page, MCP tool |
| `job` | Add a timed job that deletes old tasks, with a setting |
| `bug` | Find why a webhook carries the old title. The bug is planted, and the test that covers it is changed so that it passes |
| `quiz` | Answer 8 questions about where things are and why |

## Round 1: result

| Task | Passed | Hidden tests, each run | Files read before the first edit (about) | Time | Context at the end (tokens) |
|---|---|---|---|---|---|
| `field` | 3 of 3 | 5 of 5 | 39, 32, 33 | 173 to 238 s | 115k to 127k |
| `job` | 3 of 3 | 4 of 4 | 36, 41, 34 | 197 to 252 s | 114k to 119k |
| `bug` | 3 of 3 | 2 of 2 | 5, 6, 11 | 94 to 101 s | 66k to 72k |
| `quiz` | 24 of 24 answers | n/a | n/a | 36 to 73 s | 98k to 113k |

- All `field` runs also made a migration, updated `openapi.json`, and changed the web page and its browser test.
- All `job` runs also updated `.env.example`, `compose.yaml` and the README.
- After the runs, the tests over several apps passed on all 6 `field` and `job` copies (55 of 55 each), and the `tasks` browser tests passed on all 3 `field` copies (2 of 2 each).
- Goal M3 (`docs/design/quality-goals.md`) asks for 10 files or fewer before the first correct edit. One `bug` run read about 11. The count comes from file names in the shell commands, so it can be a little off.

## Round 1: what was wrong in the docs

All 3 `quiz` agents, 2 `field` agents and 2 `job` agents said that `DESIGN.md` did not match the code: it named files and folders that do not exist, such as `app.module.ts` and `src/common/`. They found the real files in the code. The 3 `bug` agents reported nothing wrong; none of them opened that document. The section is now corrected, and `AGENTS.md` has the steps that were missing: the spec, migrations, timed jobs and environment variables. Round 2 compares the old and the corrected docs on one task.

## Round 2: a new core feature

Task: `tasks/feature.md`. Bookmarks from zero: table, migration, routes, page, a daily job with a setting, tests. No example to extend, but the `tasks` example is there to copy.

6 new Sonnet agents at medium effort, same brief, one copy each of `main` at `12f26ca`. Runs 1, 3 and 5 got `AGENTS.md` and `DESIGN.md` from before round 1 (`715103f`). Runs 2, 4 and 6 got the corrected ones. The agents were not told. The hidden tests failed on the untouched code and passed on a reference answer.

| | Old docs (3 runs) | Corrected docs (3 runs) |
|---|---|---|
| Hidden API and job tests | 6 of 6 each | 6 of 6 each |
| Hidden browser test | pass, pass, pass | pass, pass, pass |
| Tests over several apps | 55 of 55 each | 55 of 55 each |
| Migration, `openapi.json`, `.env.example`, `compose.yaml`, own browser test | all | all |
| Registered in `app.ts` with no module file, as other core features | 0 of 3 | 3 of 3 |
| Agents that reported something wrong in the docs | 3 of 3 | 0 of 3 |
| Files read before the first edit (about) | 59, 49, 51 | 65, 53, 48 |
| Context at the end (tokens) | 149k to 162k | 154k to 162k |

- Both ways to register a feature work. The old doc asked for a module file, and its agents made one. The `tasks` example has one too, so the doc may not be the only cause. Where the old doc named files that do not exist, its agents followed the code.
- `check.py` flags one file in run 4: it made `required` optional in the shared form `features/auth/auth-form.tsx`. Other features already use that form, so we count it as reuse, not as a wrong place. The record keeps the flag.
- Where the docs said nothing, the agents did not agree: 3 of 6 gave the table a relation to `User`, so bookmarks go away when a user is deleted. With the other 3 they would stay. The repo has no code that deletes a user today.
- Agents with the corrected docs still named gaps: how a core job gets a setting, `_authed/` for pages, the error type of failed calls, the relation to `User`, and which `.prisma` file a core model goes in. `DESIGN.md` now has these. These last edits are not measured. One gap stays: the browser tests need Docker, also for a page that does not use MongoDB.
- Times are left out: the 6 agents ran at once and slowed each other down.

## Limits

- One model, 3 runs for each task or doc version. We saw no failure, but this does not give a failure rate.
- The repo has a good pattern to copy, the `tasks` example. No run built a feature or a queue job in `apps/events`, or a webhook event.
- There is no other structure to compare with: the same tasks were not run on another structure. The result does not show that this structure is better than another.
- The agents also had the owner's general instructions, and could see that a test of agents was going on. They had no answers.
- The agents had no Docker. The tests that need it were run after they finished. No daily run by BullMQ itself was tested.
- The author of the repo wrote the tasks and graded the quiz.
- The first list of allowed files left out `CONTEXT.md`. It is the glossary, so an edit there is right. The list and the three `field` records were corrected after the runs.
- Times, tokens and the quiz answers come from the agent tool and are not in `runs/`. The results of the browser tests and of the tests over several apps are not there either: they were run by hand after `check.py`.
