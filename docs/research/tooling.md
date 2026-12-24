# Tooling: monorepo, frontend, testing, CI and containers

Run 2026-12-19 and 2026-12-20. Measurements only, no final pick. Sources with quotes: `docs/research/sources/tooling.md`. Code, raw results and rerun commands: `spikes/tooling/` (README there). Merged summary JSON: `results/tooling-2026-12-19.json`. Database: SQLite file, plus Mongo 7 replica set (Testcontainers) where the test matrix needs it.

READ THIS FIRST: two to three other agents used the machine the whole time. The load average was 10 to 60 (8-core M3) during every benchmark, so each timing is indicative. Each number below is a median of runs with min and max next to it; the Docker build numbers have fewer than 5 runs (see 3.5). Runs were interleaved by tool (A, B, C, A, B, C) so the tools saw similar load. A discarded warm-up pass came first.

## 1. Question and candidates

Owner goal: one repo for the React app, backend, workers, MCP server and shared contracts; typed API calls from the OpenAPI spec; tests on SQLite and Mongo; CI that builds Docker images for ghcr.io. Scenarios: M5 (full suite one command, 5 min or less), M6 (each package builds and tests alone; affected-only CI), F3, P5 (image under 200 MB), C2 (client from the OpenAPI file; a changed field fails CI).

| Area | Candidates | Version |
|---|---|---|
| Monorepo | pnpm workspaces + Turborepo | pnpm 11.25.0, turbo 2.11.17 |
| Monorepo | Nx (pnpm workspace mode, `@nx/js` for prune) | nx 24.1.1 |
| Monorepo | moon | @moonrepo/cli 2.6.10 (Go toolchain plugin 1.5.3, JS 1.3.2) |
| Go | `go.work` | Go 1.27.5 |
| Frontend | Vite + React Router (library data mode) | vite 8.4.4, react 19.3.1, react-router 8.5.5 |
| Frontend | Vite + TanStack Router (file routes, `autoCodeSplitting`) | @tanstack/react-router 1.171.0, router-plugin 1.170.1 |
| Frontend (both) | TanStack Query, shadcn/ui + Tailwind | query 5.108.9, shadcn 4.24.1, tailwindcss 4.3.5 |
| API client | openapi-typescript + openapi-fetch | 7.13.0 + 0.17.0 |
| API client | orval (fetch client) | 8.54.0 |
| API client | @hey-api/openapi-ts (client-fetch) | 0.99.0 |
| Testing | Vitest vs Jest (ts-jest, ESM) | 5.1.2 vs 30.5.2 (ts-jest 29.4.15) |
| Testing | Testcontainers node / go; Go `testing`; Playwright | 12.2.3 / v0.45.0; 1.66.1 |
| CI | GitHub Actions, docker/build-push-action, actionlint | build-push v7, actionlint 1.7.12 |
| Runtime images | node:24-alpine (Node v24.24.0), distroless, nginx:alpine | pulled 2026-12-19 |

TypeScript is pinned to 5.9.3: npm `latest` is 7.1.2, but `openapi-typescript` declares `typescript: ^5.x` and `ts-jest` declares `>=4.3<7`. TypeScript 7 was not tried.

## 2. Method

- One skeleton, `spikes/tooling/mono/`: `apps/web` (Vite React TS, 3 pages), `apps/api` (Hono, 4 routes: `GET /quakes`, `POST /login`, `GET|POST /areas`), `apps/worker` (one job function), `apps/mcp` (one tool), `apps/api-go` (Go `net/http`, `GET /quakes`, own `go.mod`, types generated from the same spec by oapi-codegen 2.9.0), `packages/contracts` (OpenAPI 3.1 file, 155 lines, plus `openapi-typescript` output), `packages/db` (repo interface, `node:sqlite` and `mongodb` 7.10.1 adapters). `go.work` lists `apps/api-go`. Same source for all three tools.
- Three tool configs sit side by side over it: `turbo.json`, `nx.json` plus nx targets, `.moon/` plus `moon.yml`.
- Monorepo bench: `bench/monorepo.mjs`. Per tool and per rep: cold (tool cache, `dist` and `bin` removed; `node_modules`, pnpm store, Go caches kept), cached rerun, affected run after one edit in `packages/contracts/spec/openapi.yaml`, affected run after one edit in `apps/web`. Each run does `build` then `test` for all projects. `api` tests run on SQLite; the Go test starts a Mongo container in every run (7 to 9 s of the critical path, the same for all tools). Daemons off. 5 reps plus a warm-up.
- Frontend bench: `bench/frontend.mjs`, 5 interleaved runs plus warm-up: `vite build`, `tsc --noEmit`, dev server start (spawn until `GET /` answers 200) and first transform of the entry. Gzip sizes use level 9 over `dist/assets`.
- Client bench: `bench/clients.mjs`: 5 generate runs, client-layer bundle (4 entry calls through Vite lib build), wrong-field test.
- Test bench: `bench/testrunners.mjs`: the same 20 tests (`apps/api/test/api.test.ts`, Hono `app.request`, no HTTP port) under both runners, 5 runs plus warm-up, SQLite in a temp file or Mongo in one Testcontainers container (`mongo:7`, `MongoDBContainer`, replica set).
- Docker: `docker/*.Dockerfile`, `bench/dockerbuild.mjs`, `bench/imgsize.sh`. CI: `mono/.github/workflows/ci.yml` linted with actionlint in Docker. Rerun commands are in the spike README.

## 3. Results

### 3.1 Monorepo tools (7 projects, 14 tasks = build + test each)

Medians of 5 runs, min to max in brackets, seconds. Load average during the runs: 12 to 28.

| | Turborepo 2.11.17 | Nx 24.1.1 | moon 2.6.10 |
|---|---|---|---|
| Cold build+test | 22.2 (18.0 to 40.5) | 27.8 (23.7 to 41.3) | 23.6 (19.4 to 44.7) |
| Cached rerun, nothing changed | 0.94 (0.75 to 1.77) | 2.37 (1.70 to 3.27) | 1.48 (1.22 to 2.68) |
| Affected after `contracts` spec edit | 21.4, 14 of 14 tasks ran | 32.3, 14 of 14 | 23.5, 14 of 14 |
| Affected after `apps/web` edit | 6.9, 2 of 3 tasks ran (`web:build`, `web:test`; `contracts:build` cached) | 8.1, 2 of 3 | 11.0 (6.3 to 12.4), 2 of 3 |
| Config lines for build + test over the skeleton (non-blank lines) | 25 (`turbo.json` 15, Go `package.json` shim 10) | 26 (`nx.json` 16, shim 10) | 44 at the time of the bench (`.moon/workspace.yml` 6, `tasks/all.yml` 14, `toolchains.yml` 3, `api-go/moon.yml` 16, 5 one-line `moon.yml` for `dependsOn`); +8 later for Docker scaffold |
| Extra for Docker (api) | none in config; `turbo prune` is a command | 39 JSON lines of prune targets in `apps/api/package.json` | 8 lines in `workspace.yml` (`docker.scaffold.configsPhaseGlobs`) |
| Workspace graph built from | `pnpm-workspace.yaml` + `package.json` `workspace:*` | same | `moon.yml` `dependsOn` (not from `package.json`) |

What the runs show:
- Cold: ranges overlap, no difference found. The 14 tasks include a Go test that starts a Mongo container, so a floor of about 10 s is the same for all.
- Cached: all three replay 14 tasks in 1 to 3 s. Turborepo is the fastest (ranges of Turborepo and Nx just touch at 1.7 to 1.8 s).
- Affected after the `contracts` edit: every project depends on `contracts` (db and api-go through the generated types, web, api, worker, mcp through `db` or directly), so all 7 projects rebuild with all three tools. The bench edit changes a `description` string, and that text is written into both generated files (checked: `git diff` shows `@description Unix ms` changed in `schema.ts` and `// Time Unix ms` in `types.gen.go`), so this run cannot say whether a tool skips dependents when the generated output is unchanged. Not tested.
- Affected after a `web` edit: only `web` runs. Each tool did the right thing.
- moon `--affected` alone ran only the changed project (2 tasks). To get dependents I needed `--downstream deep --include-relations` (observed: with `--downstream deep` only, 2 tasks ran; with both flags, 14).
- Turborepo `--affected` and `nx affected` compare to git history. Turborepo docs: "a blobless clone with full history ... gives `--affected` the history it needs. With `actions/checkout`, set `filter: blob:none` and `fetch-depth: 0`." The CI file uses `fetch-depth: 0`.

How the Go app joins the graph:

| | How | Observed |
|---|---|---|
| Turborepo | `apps/api-go/package.json` shim (10 lines, `build`/`test` scripts, devDependency on `@rnb/contracts` so the generated Go types are produced first). Experimental native route: `futureFlags.experimentalGoWorkspaces` | Shim ran in the graph: build and test ran, cached on rerun (`bin/api` and `gen/types.gen.go` as outputs). Native route: probe on a copy outside the repo. `turbo ls` listed `api-go apps/api-go` and `go-workspace`; a dry run mapped `build` to `go build ./cmd/api`. Not run for real, no `go generate`, and no edge to `contracts` (there is no `package.json`). Docs: "Native Go workspace support is experimental and can change at any time." |
| Nx | same shim | Ran as a project; Nx inferred targets from the scripts. The docs index lists no Go plugin (searched `nx.dev/llms.txt`; community plugins not looked at) |
| moon | native: `language: go`, `.moon/toolchains.yml` with `go: {workspaces: true, inferRelationships: true}` (reads `go.work`, runs `go list --deps`) | Project found by glob. It still needed work: inherited `build`/`test` tasks from `.moon/tasks/all.yml` must be excluded for the Go project (`workspace.inheritedTasks.exclude`); `command: 'go test ./...'` printed as `go run test test ./...` the first time (moon task output) and `-count=1` inside the string failed with `invalid value "=1" for flag -count`, so I used `command: go` + `args: [...]`; `script:` was needed for `go generate && go build` (error: `unsupported_command_syntax`) |

`moon docker scaffold` needed the 8 lines (`docker.scaffold.configsPhaseGlobs`) because my tasks use the `system` toolchain and moon did not know about pnpm manifests; without them `pnpm install` failed with `ERR_PNPM_NO_PKG_MANIFEST`. The moon Docker guide on the default branch says `COPY ./.moon/docker/workspace .`; moon 2.6.10 writes `.moon/docker/configs` and `.moon/docker/sources`. The key is `configsPhaseGlobs` (the older `include` is rejected). Guide is likely for a newer major (unverified).

### 3.2 Frontend: React Router vs TanStack Router (3 pages: login, areas list, live quakes placeholder)

Both: Vite 8.4.4, same page components, TanStack Query, `openapi-fetch` from `packages/contracts`, shadcn Button, Tailwind 4. Medians of 5 interleaved runs (ms), min to max in brackets.

| | Vite + React Router 8.5.5 | Vite + TanStack Router 1.171.0 |
|---|---|---|
| Dev server ready (`GET /` 200) | 663 (521 to 920) | 1301 (915 to 1368) |
| First transform of the entry | 119 | 34 |
| Production build (`vite build`) | 1042 (907 to 1394) | 1731 (1672 to 2464) |
| `tsc --noEmit` | 3596 | 3966 |
| JS gzip (sum of chunks) | 123.7 kB, 1 file (391.7 kB raw) | 121.9 kB, 6 files (373.7 kB raw); largest chunk 101.2 kB; the login page is its own chunk of 14.5 kB gzip |
| CSS gzip | 5.0 kB | 5.0 kB |
| Router files | `main.tsx` 23 lines | `main.tsx` 10, `routes/*.tsx` 15 lines, plus generated `routeTree.gen.ts` 105 lines |
| `vite.config.ts` lines | 8 | 9 (plugin must come before `@vitejs/plugin-react`, per its install docs) |
| Wrong field name fails `tsc` | yes: `error TS2561: Object literal may only specify known properties, but 'emial' does not exist in type '{ email: string; password: string; } & {}'. Did you mean to write 'email'?` | same error |
| Playwright e2e (login page, dev server via `webServer`) | 1 passed, test 1.4 s, 8.2 s wall | 1 passed, test 1.2 s, 6.7 s wall |
| shadcn init | works | works |

shadcn: `npx shadcn@4.24.1 init -t vite -b radix -p nova -y --no-monorepo -c .` created `components.json`, `src/components/ui/button.tsx`, `src/lib/utils.ts` and updated `src/index.css`, in both apps; the production build and `tsc` passed afterwards. Without `-p <preset>` the init stops at an interactive preset question (exit 1). It needs the `@/*` path alias in `tsconfig.json` and `vite.config.ts` first (I had it).

Notes: the first benchmark pass was discarded: a leftover `vite` dev server from my own aborted run held port 56511 and gave a bogus 17 ms dev start for TanStack Router. The script now fails if the port is taken. The e2e test mocks `POST /login` with `page.route`, so it tests the page, not the API. The tests and the build here are small (3 pages), so the 0.7 s difference in build time says little about a large app. Next.js was not tested (plan says compare only).

### 3.3 OpenAPI client options (same spec, 5 generate runs)

| | openapi-typescript 7.13.0 + openapi-fetch 0.17.0 | orval 8.54.0 (`client: fetch`) | @hey-api/openapi-ts 0.99.0 (`client-fetch`) |
|---|---|---|---|
| Generate time, median (min to max), ms | 4205 (3054 to 5238) | 2399 (2012 to 2672) | 2199 (1769 to 2516) |
| Generated lines | 270 (types only) | 313 | 2186 (4 files + runtime client code in `core/` and `client/`) |
| Client-layer bundle, gzip (4 calls, Vite lib mode) | 3130 B (includes openapi-fetch) | 833 B | 4574 B |
| Wrong field name fails `tsc` | yes, TS2561 (`emial`) | yes, TS2561 | yes, TS2561 |
| `tsc` lib setting | no extra lib | needs `DOM.Iterable` (first check failed with `Property 'entries' does not exist on type 'Headers'`) | needs `DOM.Iterable` (`Property 'entries' does not exist on type 'URLSearchParams'`) |
| Upkeep status | repo README: "This project is in maintenance mode and is no longer receiving future updates. Published versions will continue to work indefinitely." Issue 2874 (2026-09-19): "openapi-typescript is in maintenance mode and won’t be getting any more updates." Applies to `openapi-fetch` too (same repo, last npm modified 2026-06-15) | `repo-health.md`: closure ratio 1, 77 releases in the window, absence factor 9, last release 2026-12-17 | not in `repo-health.md`; npm modified 2026-09-30; GitHub release list: latest 2026-06-22; 694 open issues (not compared further) |

Generate times include `pnpm run` start-up and were taken under load. The three generators produce different shapes (orval calls `fetch` directly and returns `{data, status, headers}`; hey-api returns `{data, error, response}`), so bundle sizes show the client layer only. The skeleton uses openapi-typescript + openapi-fetch because mcp-apidocs measured it (TS2353 on a renamed field, 244 TS lines); that tool is now in maintenance mode, which that earlier report did not know.

C2: a renamed or wrong request field fails `tsc` with all three. The CI file also runs the spec-to-generated-file diff for the TS types and the Go types (reuse of the drift approach in `mcp-apidocs.md` 3.3). The code-to-spec direction (a changed response field in code with no spec update) is not checked by this CI file; Hono here is hand-validated, not generated from the spec, so a handler can drift from the spec without any CI failure. Not tested.

### 3.4 Testing

Same 20 API tests, same test file, under both runners. Median of 5, ms (min to max).

| | Vitest 5.1.2 | Jest 30.5.2 + ts-jest 29.4.15 |
|---|---|---|
| SQLite file, `run` | 2188 (1965 to 2392) | 3210 (2583 to 3638) |
| Mongo 7 replica set via Testcontainers (checked once: `replSetGetStatus` returned set `rs0`, state 1, 1 member; the connection string has no `replicaSet=` and my client uses `directConnection: true`) | 9561 (8304 to 9915) | 10836 (10344 to 12522) |
| Watch-mode start to "waiting" | 1409 (1297 to 3066) | 3603 (2735 to 5147) |
| Config files and lines (non-blank) | `vitest.config.ts` 5 + `global-setup.ts` 8 = 13 | `jest.config.cjs` 8 + `jest-global-setup.mjs` 7 + `jest-global-teardown.mjs` 1 + the `NODE_OPTIONS=--experimental-vm-modules` script = 18 lines and one flag |
| ESM/TS handling | works without flags | needs `NODE_OPTIONS=--experimental-vm-modules`, `extensionsToTreatAsEsm`, a `moduleNameMapper` that strips `.js` from relative imports, and ts-jest `useESM` with its own compiler options; type diagnostics off for a fair compare |
| Dev dependencies added | `vitest` | `jest`, `ts-jest`, `@types/jest` |
| Tests passed | 20 of 20, every run | 20 of 20, every run |

The Mongo runs are dominated by the container start (about 6 to 7 s). The watch-start numbers come from a second run: with `--watch` and piped output Jest ran the tests once and printed no waiting line (cause not investigated), so Jest was measured with `--watchAll --watchman=false` and a start counts when "Ran all test suites" appears (Vitest: "Waiting for file changes"). The two markers are not the same event, so read this as a rough order only. An earlier pass gave medians of 2.4 s (Vitest) and 4.7 s (Jest), same order. The jest docs say: "Jest ships with experimental support for ECMAScript Modules (ESM). The implementation may have bugs and lack features."

Repo health (`repo-health.md`, not remeasured): vitest closure 1.01, 205 authors, last release 2026-12-16; jest closure 0.76, last release 2026-09-18, issue resolution median 174.2 h against 10 h for vitest.

Mongo setup needed in both languages: the replica set advertises the container's internal address, so a normal client cannot find a primary. Node: `new MongoClient(url, { directConnection: true })`. Go: first run without direct connection failed after 35 s: `server selection error: context deadline exceeded, current topology: { Type: ReplicaSetNoPrimary, Servers: [{ Addr: 172.17.0.3:27017, Type: Unknown }, ] }`; fixed with `options.Client().ApplyURI(uri).SetDirect(true)`.

Go (`testing` + testcontainers-go v0.45.0 `modules/mongodb` with `WithReplicaSet("rs0")`, container `tool-mongo-go`, host port 56521): one test with 2 cases (list with `minMag`, 400 on a bad value) against the `GET /quakes` handler. An early single run on a quiet machine: package time 9.3 s, wall 12.4 s, pass. Six later runs, taken while the Docker benchmark and other agents were running (load 24 to 28), took 29.6, 55.2, 34.9, 38.9, 77.1 and 45.3 s of package time (median about 42 s), so the Go numbers are not usable as a baseline; all passed. The container name is fixed at `tool-mongo-go` in the test (a parallel-run rule here; in a real repo use a random name).

### 3.5 Docker builds and image sizes (api image: Node 24, `node:24-alpine`)

Dockerfiles (`mono/docker/`): `node.turbo.Dockerfile` (41 lines, with a slim runtime stage), `node.moon.Dockerfile` (28), `node.nx.Dockerfile` (26), `web.turbo.Dockerfile`, `web.moon.Dockerfile`, `go.turbo.Dockerfile`, `go.moon.Dockerfile`. All use stages: prune or scaffold, install with a BuildKit cache mount, build, `pnpm deploy --prod --legacy` (turbo, moon) or `pnpm install --prod` on Nx's pruned output, then a small run stage, non-root user.

Time, seconds. "cold" = `docker build --no-cache` (pnpm cache mount and base images stay warm). "web change" = layer cache kept, one line appended to `apps/web`, rebuild the api image. "api change" = same for `apps/api/src/app.ts`. Runs that finished at load average 11 to 23: turbo 4 runs, moon 3, Nx 3 (fewer than 5; a long benchmark was cut short because the machine slowed 5 times over, see below). Median (min to max).

| | turbo prune --docker | moon docker scaffold | Nx prune targets |
|---|---|---|---|
| Cold build | 88.0 (69.7 to 99.1) | 129.3 (110.0 to 131.7) | 79.4 (63.3 to 110.9) |
| Rebuild after a change only in `apps/web` | 6.8 (6.6 to 13.5) | 14.4 (13.7 to 18.3) | 62.6 (59.7 to 101.1) |
| Rebuild after a change in `apps/api` | 50.3 (36.2 to 76.5) | 63.3 (50.9 to 76.5) | 75.2 (74.3 to 76.9) |
| Source pruning before install | yes: `out/json` (manifests + pruned `pnpm-lock.yaml`) then `out/full` | yes: `configs` (manifests via `configsPhaseGlobs`) then `sources` | no: the build stage runs `COPY . .` first, so any file change reinstalls; Nx prunes only the run output |
| Lockfile pruned | yes | no (moon prunes node_modules at `moon docker prune`, which I did not use; I used `pnpm deploy`) | yes, in the run output |
| Manual fix needed | `tsconfig.base.json` is not copied by prune: build failed with `error TS5083: Cannot read file '/app/tsconfig.base.json'.` Added `COPY tsconfig.base.json ./` | needed `configsPhaseGlobs` and the directory name `configs` (see 3.1) | pruned `package.json` still lists devDependencies (jest, ts-jest ...); I used `pnpm install --prod` on it |

Two more runs (moon and Nx, one each) were taken at load average 23 to 33: cold 567.8 s (moon) and 597.4 s (Nx); web change 53.4 s and 286.7 s; api change 170.9 s and 296.2 s. A further turbo run in that window gave cold 416.2 s. They are in `results/dockerbuild-merged.json` rows (part2) and are not in the medians. The web-change numbers of a second invalid pass (same file content as an earlier run hit the layer cache) were discarded (`results/dockerbuild-part2-invalid.log`). The bench was stopped at that point; it did not reach 5 runs per tool.

Image sizes (`docker images`, containerd store, unpacked; and `docker save | gzip -6` as a proxy for registry transfer):

| Image | Unpacked | gzip of `docker save` | Notes |
|---|---|---|---|
| api, turbo / moon / Nx | 252 / 252 / 253 MB | 63 / 63 / 63 MB | same run stage, so same size; all start and answer `GET /quakes` and `POST /login` |
| worker (turbo) | 250 MB | 63 MB | |
| mcp (turbo) | 274 MB | 67 MB | MCP SDK + zod |
| api, worker, mcp, slim runtime (turbo, `alpine:3.22` + stripped node) | 185 / 183 / 206 MB | 50 / 50 / 54 MB | `strip --strip-unneeded` took the node binary from 128.5 MB to 109.7 MB; app and deps are 11.3 MB; starts and answers |
| web (turbo / moon) | 102 / 102 MB | 29 MB | nginx:alpine |
| api-go (turbo, `distroless/static-debian13`) | 20.7 MB | 4 MB | `CGO_ENABLED=0`, `-ldflags='-s -w'` |
| api-go (moon) | 20.7 MB | 4 MB | same run stage; moon build took 163 s at load average 35 (one run, not comparable) |
| Bases for reference | node:24-alpine 239 MB (62 MB tar); distroless nodejs24-debian13 222 MB (55 MB tar) | | the node binary alone is 122.5 MiB |

P5 ("each service image under 200 MB") depends on how the size is read: unpacked, the plain `node:24-alpine` base is already 239 MB, so no default Node image passes; compressed, every image is under 70 MB. Only the Go image and the web image are under 200 MB unpacked without changes; the Node images pass unpacked only with the stripped-binary runtime, and then only api and worker (185, 183 MB; mcp 206 MB). Whether P5 means unpacked disk size or pull size is the owner's call.

### 3.6 CI workflow

`mono/.github/workflows/ci.yml` (119 lines), jobs: `contracts` (install with pnpm cache, regenerate TS types, `git diff --exit-code` on `schema.ts` and the Go `gen/`, run `go generate`), `test` (matrix `db_type: [sqlite, mongodb]`, `fetch-depth: 0`, `.turbo` cache, `turbo run build test --affected` on pull requests, all packages on push to main), `images` (matrix of 5 apps, each with a `target`: `run-slim` for api, worker, mcp, default for web and api-go; `docker/setup-buildx-action`, `docker/metadata-action`, `docker/build-push-action` with `cache-from: type=gha,scope=<app>` and `cache-to: type=gha,mode=max,scope=<app>`; login to `ghcr.io` with `GITHUB_TOKEN` and `push: true` only when `github.event_name == 'push' && github.ref == 'refs/heads/main'`; on pull requests the image is built and loaded, and its size is checked against 200 MB). Versions were read from the GitHub releases API on 2026-12-19.

- actionlint 1.7.12 (`rhysd/actionlint` image): exit 0, no findings. Negative test: renaming the matrix key gave `property "dbtype" is not defined in object type {db_type: string}`. `act` is not installed, so the workflow was not run locally.
- Never run: the GHCR push, the GHA cache, the matrix, the Mongo job (the `mongodb` matrix leg sets `DB_TYPE=mongodb`, which `apps/api` honours; the Mongo test container itself needs Docker on the runner, which `ubuntu-latest` has).
- Known gaps in the file (inferred from reading it, not tested): the matrix `DB_TYPE` only reaches `apps/api` tests; the `images` matrix builds the Node and Go images with the turbo Dockerfiles only, and its `load: true` path loads one image per job, so a mismatched `docker image inspect` tag would fail the size check; the PR image size check uses the first tag from `metadata-action` (the sha tag). The size gate reads `docker image inspect .Size`: on this Mac (containerd store) that gave 62.4 MB for `node:24-alpine` while `docker images` said 239 MB. On a runner with the classic store it is probably the unpacked size (inferred, never run). Measured unpacked `run-slim` sizes: api 185 MB, worker 183 MB, mcp 206 MB. So under the unpacked reading the mcp image fails the 200 MB gate; under the containerd reading every image passes. The docs for the gha cache backend say the `docker` driver needs the containerd image store, which `setup-buildx-action` avoids by creating a `docker-container` builder (inferred).

## 4. Repo health (from `docs/research/repo-health.md`, not remeasured)

| Repo | Issue first resp. (h, median/p90) | PR closure ratio | Release count (window) | Latest release | Absence factor | Scorecard |
|---|---|---|---|---|---|---|
| vercel/turborepo | 7.8 / 80.6 | 0.98 | 471 | 2026-12-17 | 1 | not scanned |
| nrwl/nx | 27 / 186.6 | 0.95 | 199 | 2026-12-12 | 3 | 8 |
| moonrepo/moon | 47.3 / 680.4 | 1.01 | 67 | 2026-12-16 | 1 | not scanned |
| pnpm/pnpm | 1.7 / 11.6 | 0.99 | 221 | 2026-12-17 | 1 | 7.7 |
| vitejs/vite | 13.5 / 171.5 | 0.86 | 113 | 2026-12-15 | 3 | 6.8 |
| remix-run/react-router | 44.5 / 1146.6 | 0.91 | 36 | 2026-12-16 | 2 | 5.9 |
| TanStack/router | 9.8 / 518.1 | 0.78 | 1841 | 2026-12-05 | 3 | not scanned |
| TanStack/query | 28.2 / 450.8 | 0.94 | 2011 | 2026-12-18 | 1 | not scanned |
| openapi-ts/openapi-typescript | 373.8 / 2216 | 0.93 | 9 | 2026-02-11 | 1 | not scanned |
| orval-labs/orval | 5.1 / 135.5 | 1 | 77 | 2026-12-17 | 9 | not scanned |
| vitest-dev/vitest | 10.4 / 175.8 | 1.01 | 48 | 2026-12-16 | 2 | not scanned |
| jestjs/jest | 65.9 / 1302.3 | 0.76 | 7 | 2026-09-18 | 2 | not scanned |
| testcontainers/testcontainers-node | 116.9 / 786.6 | 0.91 | 14 | 2026-12-14 | 2 | 5.5 |
| testcontainers/testcontainers-go | 45.8 / 1630.8 | 0.94 | 5 | 2026-11-05 | 1 | 6.3 |
| microsoft/playwright | 3.7 / 53.8 | 0.97 | 18 | 2026-12-18 | 3 | 6.5 |

Release counts of monorepo projects (Turborepo, Nx, TanStack) include many tags and are not like for like (repo-health.md note). openapi-typescript's repo is in maintenance mode (its own README and issue 2874), which the health table shows as one release in the last 10 months (2026-02-11).

## 5. Data favors

- Monorepo, speed: "No difference found" on a cold build+test (medians 22.2, 27.8 and 23.6 s with overlapping ranges). Data favors Turborepo on a cached rerun (0.94 s against 1.48 s moon and 2.37 s Nx) and, by a smaller margin, on an affected run after a web edit (6.9 s against 8.1 s and 11.0 s), because its ranges are lowest; under this load the gaps are 1 to 4 s and could change.
- Monorepo, affected-only (M6): "No difference found": after a `web` edit all three ran only web (2 of 3 tasks, the third cached); after a `contracts` edit all three ran all 7 projects, because everything depends on `contracts`.
- Monorepo, config size: data favors Turborepo and Nx (25 and 26 lines) over moon (44 lines, +8 for Docker) for this skeleton.
- Go in the graph: data favors moon for native Go support (it reads `go.work`, `inferRelationships` from `go list`), at the cost of explicit task syntax work; Turborepo and Nx needed a 10-line `package.json` shim, and Turborepo's native route is documented as experimental (not run end to end).
- Docker per app: data favors Turborepo `prune --docker` because a web-only change rebuilt the api image in 6.8 s against 14.4 s (moon) and 62.6 s (Nx, which has no source pruning: any file change reruns the install layer). Cold builds: no clear difference (79 to 129 s medians, wide ranges, small n).
- Image size (P5): "No difference found" between the tools (api 252 to 253 MB unpacked, 63 MB compressed): size comes from the base image, not from the prune tool. The 200 MB target is met by the Go image (20.7 MB), the web image (102 MB) and api and worker with the stripped-binary alpine runtime (185 and 183 MB; mcp is 206 MB and still over).
- Frontend: data favors Vite + React Router on build time (1.04 s against 1.73 s) and dev start (0.66 s against 1.30 s) in this 3-page app, with non-overlapping build ranges and slightly overlapping dev-start ranges; data favors TanStack Router on initial chunk size (largest chunk 101 kB against 124 kB gzip, from automatic route splitting; total 121.9 against 123.7 kB). The wrong-field check, shadcn init and the Playwright test gave the same result on both.
- OpenAPI client: data favors not starting new work on openapi-typescript/openapi-fetch: the maintainer states it gets no more updates, including security patches. Orval (833 B client layer, 2.4 s generate, PR closure ratio 1, absence factor 9) and hey-api (4.6 kB, 2.2 s) both passed the wrong-field `tsc` check; I did not test orval's react-query output or hey-api's TanStack Query plugin, so the pick between them is not settled by this data.
- Test runner: data favors Vitest: 2.19 s against 3.21 s on SQLite, 9.56 s against 10.84 s on Mongo (container start dominates), watch start 1.4 s against 3.6 s, and 13 config lines with no flags against 18 lines and an experimental Node flag. Same 20 tests, 20 passed on both.
- Go tests and e2e: Go `testing` + testcontainers-go and Playwright both work against the spike; the Go timing is not usable (see 3.4).
- CI: the workflow lints clean; nothing in it ran.

## 6. Open questions and limits

- Timings were taken at load average 10 to 60, and Docker timings slowed up to 5 times when other agents' jobs started. All timing is indicative. The Docker benchmark has 3 to 4 clean runs per tool, not 5. The Go test timing is unusable as a baseline.
- `act` is not installed, so the workflow was never executed; the GHCR push, the GHA cache, and the matrix legs are unverified. The GHCR push spike stays deferred as the owner decided.
- Moon: `moon docker prune` and the JS toolchain (proto-managed Node and pnpm) were not used; the moon Dockerfile uses `system` tasks. Using the toolchain on `node:alpine` needs `MOON_TOOLCHAIN_FORCE_GLOBALS` per the moon guide ("does not provide pre-built binaries for the Alpine target"); not tried.
- Nx: no Docker builds for web or Go (Nx's prune targets are for Node packages); the Nx Go story beyond a shim was not examined. Moon web and Go images were built once each (web 474 s and Go 163 s at load average 25 to 35, not comparable); Nx web and Go images were not built.
- Turborepo's native Go support was probed on a copy, not run in the repo.
- The frontend bench is a 3-page app; no live Socket.IO view (a placeholder only); Next.js not compared.
- `openapi-react-query` (0.5.4, npm modified 2026-02-11) belongs to the same maintenance-mode repo; orval and hey-api hooks were not generated.
- TypeScript 7.1.2 (npm latest) was not tried; the skeleton pins 5.9.3.
- The Mongo tests share one container per run and use one database per test; Mongo ids in `MongoRepo.addArea` come from a count, which is not safe for concurrent writes (spike code).
- The api-go test container name and host port are fixed (parallel-run rule); remove that in a real repo.
- In the sources file, the Testcontainers node page was read for `MongoDBContainer`, but the fetched text has no line about replica sets; the replica-set behaviour was observed by running it.
