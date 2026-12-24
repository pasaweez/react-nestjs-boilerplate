# Project structure and agent guidance files (area: structure)

Written 2026-12-19. Docs research only: no build, no Docker, no install, no benchmark (a CPU benchmark was running). Sources with exact quotes: `docs/research/sources/structure.md` (102 quotes, all checked against raw pages by `spikes/structure/claims.py`). Trees: `docs/research/structure-trees.md`. Quote tags below look like (go-layout): the heading in the sources file.

## 1. Question and candidates

Question: which layout lets people and coding agents extend react-nestjs-boilerplate correctly (React app, TS or Go API, workers, MCP server, shared contracts, monorepo root)? Scenarios: M1 (new endpoint with test), M2 (new queue job), M3 (fix a seeded bug), M6 (each package builds and tests alone), I2 (root CLAUDE.md and AGENTS.md under 150 lines).

Candidates: feature-first and layer-first trees on pnpm workspaces + Turborepo (Nx and moon listed, not compared). Community layouts: golang-standards/project-layout, bulletproof-react, Feature-Sliced Design, vertical slice architecture, Ben Johnson's Standard Package Layout.

## 2. Method

Fetched 19 official and community pages on 2026-12-19 with `spikes/structure/fetch.sh` (curl, `gh api`), converted to text, and verified every quote by script. Rerun: `cd spikes/structure && bash fetch.sh && python3 -I claims.py`. Nothing was built or measured.

## 3. Results: docs only, no measurement

### 3.1 Official guidance per stack

| Source | What it says about structure | Quote (sources file section) |
|---|---|---|
| go.dev Organizing a Go module | Server: logic in `internal/`, commands in `cmd/`; split off shareable packages into their own modules; names "very large variance" among server projects | "keep the Go packages implementing the server’s logic in the internal directory" (go-layout) |
| NestJS | Modules are the unit; a feature module groups controller and service; monorepo mode is optional and can be adopted later | "Modules are the recommended way to organize your components." (NestJS) |
| React docs (legacy site) | No opinion; feature or file-type grouping both fine; keep nesting to 3 or 4 levels; colocate what changes together | "React doesn’t have opinions on how you put files into folders." (React docs) |
| Vite | `index.html` is the entry at the project root; works in a monorepo | "index.html is front-and-central instead of being tucked away inside public." (Vite) |
| Turborepo | `apps/` for applications and services, `packages/` for the rest; every package has its own `package.json`; no nested packages; `turbo prune <app> --docker` for per-app images | "We recommend starting with splitting your packages into apps/ for applications and services and packages/ for everything else" (Turborepo) |
| Nx | Flat or grouped layout; "Nx works with any folder structure you choose"; group libraries by domain, not by technical type; keep apps thin | "Group libraries by the application or business domain they serve, not by their technical type." (Nx) |
| pnpm | `pnpm-workspace.yaml` at the root lists the projects; `workspace:` protocol links only local packages | "A workspace must have a pnpm-workspace.yaml file in its root." (pnpm workspaces) |
| Go workspaces | `go.work` joins local modules; committing it is "generally inadvisable" except for modules developed only with each other | go.dev module reference (Go workspaces) |

What the Go team says about golang-standards/project-layout: `rsc` (issue #117, 2021-04-09): "It is unfortunate that this is being put forth as "golang-standards" when it really is not." Same issue: "the _vast_ majority of packages in the Go ecosystem do _not_ put the importable packages in a `pkg` subdirectory." The README says it is "NOT an official standard defined by the core Go dev team" and links to go.dev. `rakyll` (2021-04-17) and `ianlancetaylor` (2023-05-17) agree in the thread. The thread does not say whether they speak for the Go team as an institution (unverified).

### 3.2 Community layouts

| Layout | Author | Claim | Disputed by |
|---|---|---|---|
| golang-standards/project-layout | community repo (golang-standards org) | Folders such as `/cmd`, `/internal`, `/pkg`, `/api`, `/configs`, `/deployments`, `/test` | Go team members `rsc`, `rakyll`, `ianlancetaylor` (3.1); README admits "it's not universally accepted" |
| bulletproof-react | Alan Alexander (`alan2207`), repo 2021-05-30 | Most code in `src/features/`; no cross-feature imports; flow shared -> features -> app | no primary-source dispute found; README: "an opinionated guide" |
| Feature-Sliced Design | feature-sliced org, docs repo 2021-01-10 | 7 layers, slices by domain, segments by purpose; frontend only; a layer imports only from layers below | no primary-source dispute found |
| Vertical slice architecture | Jimmy Bogard | "my architecture is built around distinct requests"; "Minimize coupling between slices, and maximize coupling in a slice." | author names a limit: it "does assume that your team understands code smells and refactoring"; no third-party primary dispute found |
| Standard Package Layout | Ben Johnson | Go: root package holds domain types and depends on nothing; subpackages by dependency; shared `mock` | no primary-source dispute found |

Shared pattern: the four app-level sources (bulletproof-react, FSD, vertical slice, Nx) group by domain first and put technical layers inside; none of them says the grouping is mandatory (Nx: "not requirements"; React: "choosing the “right” one in the beginning isn’t very important"). They differ on what may import what: bulletproof-react and FSD forbid cross-feature imports (lint rules), Bogard allows little sharing, Nx allows a `shared` area ("Promote a library into shared when a second domain needs it"). Ben Johnson differs by grouping Go packages by dependency (adapter), not by feature or layer.

### 3.3 Feature-first vs layer-first, and where the other files live

- Feature-first is the first example in React docs, NestJS (feature module), bulletproof-react, Nx, Bogard and FSD. Layer-first ("grouping by file type") is the second example in React docs, which also says projects "often use a mix of both". No source I read measured which is better for coding agents; that is what the trial is for.
- Tests: Nest keeps e2e tests in `test/` ("Keep your e2e test files inside the test directory"); React docs colocate tests with code; Go puts `_test.go` beside the source (go-layout tree). Inferred rule for both trees: unit beside, integration in `test/`.
- OpenAPI / AsyncAPI specs: no official source found for where they live. golang-standards puts them in `/api` ("OpenAPI/Swagger specs, JSON schema files, protocol definition files."), a disputed source. The trees put them in `packages/contracts/spec/` (inferred: one shared place for TS, Go and the React client, C2).
- Migrations: no primary source found on location. `docs/research/data-layer.md`: "Not measured: real migration-file workflows"; no usable Mongo migration tool in that spike. The trees use `packages/db/migrations/sqlite/` and `migrations/mongo/` (inferred).
- Env config: no primary source found for a rule. golang-standards `/configs` is "Configuration file templates or default configs."; bulletproof-react has `config/` for "exported env variables". The trees use one root `.env.example` and one `src/config.ts` per app (inferred).
- Docker: Turborepo `turbo prune api --docker` ("It only includes workspaces which api depends on"), so one `Dockerfile` per app built from the root. golang-standards `/deployments` would hold compose files; the trees keep `compose.yaml` at the root (inferred).
- Repo health (`repo-health.md`, cited not remeasured): Turborepo closure ratio 0.98, absence factor 1 (3241 commits, 153 authors); Nx 0.95, absence factor 3, Scorecard 8; pnpm 0.99, absence factor 1, Scorecard 7.7; moon 1.01, absence factor 1.

### 3.4 Agent guidance files: loading rules as documented

Claude Code memory docs (https://code.claude.com/docs/en/memory):
1. Launch: CLAUDE.md and CLAUDE.local.md "in the directory hierarchy above the working directory are loaded at launch. Files in subdirectories load on demand."
2. On demand: a subdirectory file loads "once Claude reads, writes, or edits another file in that subdirectory."
3. Order and conflict: "All discovered files are concatenated into context rather than overriding each other"; highest directory first, the one nearest the working directory last; "if two instructions contradict each other, Claude may pick one arbitrarily."
4. Imports: `@path`, relative to the importing file, "a maximum depth of four hops"; "Imports help you organize a long file but don’t reduce its context cost".
5. AGENTS.md: "By default, Claude reads AGENTS.md only when you have no CLAUDE.md in your working directory or above it." A `CLAUDE.md` that imports `@AGENTS.md` loads it; an already loaded AGENTS.md is not read twice. The setting that reads both (`claude-md-and-agents-md`) is read from user, `--settings` or managed settings and "ignores it in project and local settings files", so a repo cannot switch it on. A subdirectory AGENTS.md loads when Claude opens a file there with the Read tool and "that subdirectory has none of the three CLAUDE.md files of its own". Reading AGENTS.md directly needs Claude Code v2.1.277 or later.
6. Compaction: the project-root CLAUDE.md is re-read from disk after `/compact`; nested files and `paths:` rules load again on demand.
7. Not enforced: "They aren’t enforced configuration." A rule with no exceptions belongs in a hook (best-practices).

agents.md (https://agents.md/): a plain Markdown file with no required fields; "Place another AGENTS.md inside each package. Agents automatically read the nearest file in the directory tree, so the closest one takes precedence"; "The closest AGENTS.md to the edited file wins". No length guidance is given on that site (absence, searched the fetched text).

The two specs resolve conflicts differently: agents.md says nearest wins; Claude Code concatenates and may pick either. So root and package files must never repeat or contradict each other.

Length: Anthropic: "target under 200 lines per CLAUDE.md file" and "every line in it takes a little of Claude’s attention on every task". I2 (under 150 lines each) is stricter, so draft to 150. Because imports add to context, the I2 check should count a CLAUDE.md plus everything it imports (proposed change to the CI check).

What belongs where (decision from the sources, no measurement yet):
- Root: what applies everywhere ("coding standards and commit conventions"), the exact commands (install, run one test, typecheck, lint, build one package with `turbo --filter`), the four placement rules, and gotchas ("Places where the code is misleading").
- Per package: "conventions specific to that area’s stack", the package's own commands, its entry points, what it must not import. Nothing already in the root.
- Not in either: a layout tour. Best-practices: "Describe your architecture and file layout in CLAUDE.mdClaude reads the repo itself. Only write down what isn’t in there." The memory docs give a concrete placement rule as good style ("API handlers live in src/api/handlers/"). So keep to the four placement rules and leave the tree to `ls`.
- Hooks, not prose, for zero-exception rules (never hand-edit `packages/contracts/src/generated/`, never commit `.env`).
- Because of loading rule 5, ship `AGENTS.md` with the content and a `CLAUDE.md` that holds `@AGENTS.md` plus Claude-only lines, in the root and in every package. Cost: two files per place, both counted by I2.

## 4. Candidate outlines (drafts, not final)

Tags: [mem] memory docs, [lc] large-codebases page, [bp] best-practices page, [am] agents.md, [turbo], [nest], [go], [inf] inferred. The `<...>` placeholders are filled after the trial picks a tree.

### 4.1 Root `AGENTS.md`

```
# react-nestjs-boilerplate
One line: React SPA + API + worker + MCP server on a shared contract.   [bp: only what the code does not show]

## Commands   [bp: "the exact test, typecheck, and lint commands, and how to run a single test file"]
- Install: pnpm install
- Test one package: pnpm turbo run test --filter=<package>
- Run one test file: pnpm --filter <package> vitest run <path>
- Typecheck / lint: pnpm turbo run typecheck lint
- Dev stack: docker compose up
- Regenerate client from spec: pnpm --filter @rnb/contracts generate

## Where new code goes   [mem: "API handlers live in src/api/handlers/" style rules]
- New endpoint: <tree rule: spec file, controller, service, test paths>
- New queue job: <tree rule: schema in contracts, handler path, register in main.ts>
- New entity: <tree rule: db folder, both adapters, both migrations>
- New test: <unit beside file, e2e in the app's test/>

## Rules
- Edit specs only in packages/contracts/spec/. Never edit packages/contracts/src/generated/.   [inf; enforce by hook per bp]
- Apps import other packages by name (@rnb/contracts), never by relative path.   [turbo: exports entrypoints]
- Change DB code only in packages/db; service code never names SQLite or Mongo.   [plan M4/F1]
- No package.json below apps/* or packages/*.   [turbo: no nested packages]

## Gotchas   [bp: "Places where the code is misleading"]
- Node: run `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH` (Homebrew node is broken).   [environment note in agent-brief.md]
- Integration tests need DB_TYPE and a running Redis, see .env.example.

## Per-package files
- apps/web, apps/api, apps/worker, apps/mcp, packages/contracts, packages/db each have AGENTS.md. Read the one for the package you edit.   [lc: root sets repo-wide rules, each subdirectory adds its own]
```

### 4.2 Root `CLAUDE.md`

```
@AGENTS.md

# Claude-only
- Prefer the hooks in .claude/settings.json over repeating rules here.   [bp: zero-exception rules belong in hooks]
```

### 4.3 One per-package outline, `apps/api/AGENTS.md` (`CLAUDE.md` is the same two-line import)

```
# apps/api
REST + Socket.IO + auth. Entry: src/main.ts, src/app.module.ts.   [lc: conventions specific to that area]

## Commands
- Test: pnpm --filter @rnb/api test        E2E: pnpm --filter @rnb/api test:e2e
- Dev: pnpm --filter @rnb/api dev

## Where things go
- <tree rule: route file, service file, DTO file for this feature>
- Env variables: read only in src/config.ts.   [inf]
- Specs: never here; edit packages/contracts/spec/openapi.yaml, then regenerate.   [inf]

## Must not
- Import from apps/worker or apps/mcp.   [turbo: packages are units with own entrypoints]
- Call process.env outside src/config.ts.   [inf]
- Name a database type. Use repository interfaces from @rnb/db.   [plan M4]
```

Go variant of the same file: replace the commands with `go test ./...`, `go run ./cmd/api`; entry `cmd/api/main.go`; generated code in `internal/api/gen/`; "It’s recommended to keep packages in internal as much as possible." [go].

Line counts (script output, `wc -l` on each fenced block): see section 5.

## 5. Line counts against I2 (script output)

Counted by `spikes/structure/count_and_check.py` over the fenced blocks of section 4, 2026-12-19:

- root AGENTS.md: 29 lines
- root CLAUDE.md: 4 lines
- apps/api/AGENTS.md: 16 lines

I2 limit: under 150 lines each. All three drafts are far below it; the real files will grow with the four tree-specific rules, so the margin is about 110 lines at the root.

## 6. Data favors

- Q1 official guidance: no official source prescribes feature-first or layer-first for the whole repo. Turborepo and Nx fix only the top level (`apps/`, `packages/`); Go fixes `cmd/` + `internal/`; React and Nest allow both. Data favors: no difference found between feature-first and layer-first from docs alone.
- Q2 community: of the sources read, only golang-standards has a primary-source dispute (Go team members), and the Go docs differ from it on `pkg`. Data favors: use go.dev's layout for the Go variant and treat golang-standards only as a source of folder names for non-Go files.
- Q3: feature-first is the first-listed or default style in 5 of 6 app-level sources; tests, specs, migrations, env and Docker have no primary rule beyond Nest's `test/` folder and Turborepo's prune. Data favors: no difference found; placement of those files is inferred and the trial must check it.
- Q4: data favors `AGENTS.md` for content plus a `CLAUDE.md` that imports it, at the root and in each package, because Claude Code reads AGENTS.md only when no CLAUDE.md exists and the setting that changes this cannot be set in the repo.
- Q5: two trees written, identical except for the feature/layer axis (`structure-trees.md`).
- Q6: outlines drafted in section 4, every rule tagged with a source or "inferred".

## 7. Open questions and limits

- Whether `packages/db` should exist: the stated shape lists only `packages/contracts`, but api, worker and MCP all need the data layer; I added it to both trees. Confirm.
- react.dev: no page found at the probed path (404). Only the legacy docs site was read.
- Nest unit-test location is inferred from an example file name, not a stated rule.
- Not read or not available: Nx and moon deeper docs, FSD criticism by primary sources, any official guidance on where to keep AsyncAPI/OpenAPI specs.
- Claude Code behaviour is taken from the docs dated 2026-12-19. Not tested in a session: does a per-package `CLAUDE.md` that imports `@AGENTS.md` load when an agent first edits a file in that package, and is the line cost what the docs say. The trial or a 3-minute check with `/context all` can answer both (not run here; no agent session was started).
- go.work commit advice is my reading of the Go reference's exception.
- Tree B in Go may suffer from package naming and import cycles (Ben Johnson); a prediction only.
- Nothing here measures agent success. M1 to M3 need the Step 2 trial.
