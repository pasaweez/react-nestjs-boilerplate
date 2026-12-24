# Shared brief for react-nestjs-boilerplate research agents

Read this whole file before any work. Your task prompt names your area and adds area-specific questions.

## Why this work exists

The owner is building react-nestjs-boilerplate: a reusable boilerplate (React frontend, backend in TypeScript or Go) and a demo app, Quake Watch, that uses all 12 capabilities in `docs/research/plan.md` (USGS earthquake feed, live push, workers, webhooks, MCP, DB switch Postgres/SQLite/MongoDB by config). The owner picks every library himself. Your job is evidence: what each candidate does, measured. You recommend nothing as a final pick. You end with "data favors X because <observed result>", or "no difference found".

Database scope (owner, 2026-12-20): SQLite is the main database, MongoDB the second. The team does not use Postgres; do not build Postgres spikes. Where a spike needs a database, use SQLite, and add Mongo when the area depends on the DB.

Read first: `docs/research/plan.md` (your area's section and section 0), `docs/design/quality-goals.md` (the scenarios your spikes check), `docs/research/repo-health.md` (health numbers already measured; cite them, don't remeasure).

## Environment (verified 2026-12-19)

- Mac: Apple M3, 16 GB RAM, macOS 27.2.1. Docker 29.1.3 with 8 CPUs and about 8 GB for containers.
- Node: Homebrew `node` is BROKEN (missing libllhttp). Always run `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH` first. Node v24.20.0, npm 11.19.0, pnpm through `corepack pnpm` (11.25.0).
- Go 1.27.5. hyperfine 2.0.0. psql 18.6.
- Not installed: k6, autocannon, toxiproxy, redis, mongod. Run services in Docker (Testcontainers or `docker run`), and load tools via `npx autocannon` or the `grafana/k6` Docker image. Toxiproxy via the `ghcr.io/shopify/toxiproxy` image.
- Do not install anything system-wide with Homebrew, and do not fix the Homebrew node.

## Where things go

- Spikes: `spikes/<area>/<candidate>/`. Throwaway, but commit the source and a README with the exact commands to rerun. Gitignore `node_modules`, Go build output, and large raw result files.
- Benchmark scripts: `spikes/<area>/bench/`. Summary results as JSON in `results/<area>-<YYYY-MM-DD>.json`.
- Report: `docs/research/<area>.md`.
- Sources: `docs/research/sources/<area>.md`. One entry per source: title, URL, fetch date, exact quotes with section name, and what you used it for. A later step files these in the owner's notes, so the quotes must be exact text from the page.
- Commit only your own paths: `git -C <repo> add -- <paths>` then `git -C <repo> commit -m "<area>: ..." -- <paths>`. Never add a remote or push.

## Evidence rules

- Primary sources only: specs, official docs, source code, release notes, GitHub issues by maintainers. Star counts, listicles and blog rankings are not evidence.
- Each claim: an exact quote, URL and fetch date, or a measurement you ran. Label anything else "inferred" or "unverified".
- Check versions against the npm registry or Go module proxy on the day you run. Record the exact version used in each spike.
- If WebFetch is blocked (403, bot wall, JS-only page), try the raw GitHub file, the npm registry JSON, or `gh api`. Say when a page could not be read.

## Benchmark rules (only for areas the task says to benchmark)

- Same machine, nothing heavy running in parallel. Note Docker resource limits.
- Warm-up before measuring. At least 5 runs. Report median, p95, p99 and the spread between runs (min and max of the per-run medians). Report memory (RSS) where it matters.
- Record versions of every library, Node/Go, and DB images.
- Explain each number: what limits it (CPU, DB, network, the load tool itself). If the load tool saturates before the server, say so and fix the setup.
- Same contract and same work for every candidate. Same DB, same pool size, same payload, same logging level (off).
- Commit the scripts so anyone can rerun them; put the rerun command in the report.

## Report format (`docs/research/<area>.md`)

1. Question and candidates, with versions.
2. Method: what you built, what you ran, how to rerun.
3. Results: a comparison table with measured numbers, then notes per candidate (what worked, what failed, the exact error).
4. Repo health: cite the relevant rows from `repo-health.md`.
5. "Data favors X because <observed result>." One line per question. "No difference found" is a valid answer.
6. Open questions and limits.

Keep prose short. Tables are fine in the repo report.

## Reply

Reply with the report path, the commit hash, and at most 15 lines: the key numbers, what failed, and what you could not verify. Everything else goes in the files.
