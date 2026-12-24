# Can a new coding agent work in this repo?

Question: does an agent that has never seen this repo find the right place, keep the rules, and finish the work?

Answer (2026-12-24): yes, for work inside an existing feature. 9 of 9 code runs passed hidden tests, with 0 files in the wrong place. They broke none of the 3 rules that `check.py` tests. The design doc was out of date, and 7 of the 12 agents reported it.

## Method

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

## Result

| Task | Passed | Hidden tests, each run | Files read before the first edit (about) | Time | Tokens |
|---|---|---|---|---|---|
| `field` | 3 of 3 | 5 of 5 | 39, 32, 33 | 173 to 238 s | 115k to 127k |
| `job` | 3 of 3 | 4 of 4 | 36, 41, 34 | 197 to 252 s | 114k to 119k |
| `bug` | 3 of 3 | 2 of 2 | 5, 6, 11 | 94 to 101 s | 66k to 72k |
| `quiz` | 24 of 24 answers | n/a | n/a | 36 to 73 s | 98k to 113k |

- All `field` runs also made a migration, updated `openapi.json`, and changed the web page and its browser test.
- All `job` runs also updated `.env.example`, `compose.yaml` and the README.
- After the runs, the tests over several apps passed on all 6 `field` and `job` copies (55 of 55 each), and the `tasks` browser tests passed on all 3 `field` copies (2 of 2 each).
- Goal M3 (`docs/design/quality-goals.md`) asks for 10 files or fewer before the first correct edit. One `bug` run read about 11. The count comes from file names in the shell commands, so it can be a little off.

## What was wrong in the docs

All 3 `quiz` agents, 2 `field` agents and 2 `job` agents said that `DESIGN.md` did not match the code: it named files and folders that do not exist, such as `app.module.ts` and `src/common/`. They found the real files in the code. The 3 `bug` agents reported nothing wrong; none of them opened that document. The section is now corrected, and `AGENTS.md` has the steps that were missing: the spec, migrations, timed jobs and environment variables. The trial was not run again after that, so the effect of these edits is not measured.

## Limits

- One model, 3 runs for each task. We saw no failure, but this does not give a failure rate.
- The code tasks are all in the `tasks` example, which has a good pattern to copy. No run built a new feature, page, or queue job in `apps/events`.
- There is no control: the same tasks were not run on another structure. The result does not show that this structure is better than another.
- The agents also had the owner's general instructions, and could see that a test of agents was going on. They had no answers.
- The agents had no Docker. The tests that need it were run after they finished. The daily run of the `job` task by BullMQ was not tested.
- The author of the repo wrote the tasks and graded the quiz.
- The first list of allowed files left out `CONTEXT.md`. It is the glossary, so an edit there is right. The list and the three `field` records were corrected after the runs.
- Times, tokens and the quiz answers come from the agent tool and are not in `runs/`.
