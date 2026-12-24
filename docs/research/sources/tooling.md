# Sources: tooling (monorepo, frontend, testing, CI and containers)

Fetched 2026-12-19 by `spikes/tooling/docs-cache/` (curl, `gh api`; raw text kept there; the large `.html`/`.md` pages are gitignored and not committed, rerun by fetching the URLs). Quotes are exact lines from the fetched text (markup tags removed only where the page is HTML). Project: react-nestjs-boilerplate. Used for: `docs/research/tooling.md`.

## Turborepo: Docker guide

- URL: https://turborepo.dev/docs/guides/tools/docker (fetched as `.md`, page `lastUpdated: 2026-12-19`)
- Section "The solution": "Running this command creates a **pruned version of your monorepo** inside an `./out` directory. It only includes workspaces which `api` depends on. It also **prunes the lockfile** so that only the relevant `node_modules` will be downloaded."
- Section "The --docker flag": "Splitting up **dependencies** and **source files** in this way lets us **only run `npm install` when dependencies change** - giving us a much larger speedup."
- Used for: `turbo prune <pkg> --docker` Dockerfile design (json/ then full/ layers).

## Turborepo: structuring a repository

- URL: https://turborepo.dev/docs/crafting-your-repository/structuring-a-repository
- Section "Anatomy of a package": "We recommend starting with splitting your packages into `apps/` for applications and services and `packages/` for everything else, like libraries and tooling."
- Used for: top-level monorepo shape (`apps/`, `packages/`).

## Turborepo: run reference (`--affected`)

- URL: https://turborepo.dev/docs/reference/run
- Section "--affected": "Filter to only packages that are affected by changes on the current branch."
- Same section: "For example, a blobless clone with full history (`git clone --filter=blob:none`, without `--depth`) gives `--affected` the history it needs. With `actions/checkout`, set `filter: blob:none` and `fetch-depth: 0`."
- Used for: CI `fetch-depth: 0` and the `--affected` step.

## Turborepo: multi-language support

- URL: https://turborepo.dev/docs/guides/multi-language
- Opening: "Turborepo can run other language toolchains through scripts in `package.json`. Add a package for each independently cacheable project and declare its dependencies so Turborepo can order tasks and invalidate cached results."
- Used for: the `package.json` shim for the Go app.

## Turborepo: Go (experimental)

- URL: https://turborepo.dev/docs/guides/tools/go
- "Native Go workspace support is experimental and can change at any time. The" (blockquote, line continues "initial supported range is Go 1.22 and newer.")
- Section "Built-in tasks": "Builds use [Go's default output behavior](https://pkg.go.dev/cmd/go#hdr-Compile_packages_and_dependencies): the binary is written directly into the module directory, not `dist/` or `bin/`."
- Section "Enable Go workspaces": the future flag is `"futureFlags": { "experimentalGoWorkspaces": true }`.
- Used for: Go in the Turborepo graph without a shim (probe run in the report, section 3.1).

## Nx: affected

- URL: https://nx.dev/docs/features/ci-features/affected (fetched as `.md`)
- "`nx affected` selects and runs only the tasks that need to run for the given changes."
- Used for: affected-only CI step.

## Nx: pruning projects for deployment

- URL: https://nx.dev/docs/kb/deploying-node-projects (fetched as `.md`)
- Opening: "Pruning generates a standalone `package.json`, a pruned lockfile, and copies any workspace libraries your app depends on."
- Section "How pruning works": "`prune-lockfile` (`@nx/js:prune-lockfile`) reads your project `package.json`, generates a minimal `package.json`, and creates a pruned lockfile containing only production dependencies."
- Section "Set up prune targets": "Nx 23.2 and later emit `pnpm-workspace.yaml` and, when needed, `patches/` and `local_path_modules/`."
- Used for: Nx `prune` targets (`@nx/js:prune-lockfile`, `@nx/js:copy-workspace-modules`) and the Dockerfile.

## Nx: prepare applications for deployment via CI

- URL: https://nx.dev/docs/guides/ci-deployment.md
- Note at top: "If your workspace uses TS project references (the default for new workspaces), use the [prune workflow](/docs/kb/deploying-node-projects) instead. The `generatePackageJson` approach below applies to workspaces without TS Solution Setup."
- Used for: choosing the prune-target route over `generatePackageJson`.

## moon: Docker integration guide

- URL: https://moonrepo.dev/docs/guides/docker (read from the moonrepo/moon repo, `website/docs/guides/docker.mdx`, branch default, via `gh api`)
- Section "Requirements": "The first requirement, which is very important, is adding `.moon/cache` to the workspace root `.dockerignore` (moon assumes builds are running from the root)."
- Section "Pruning extraneous files": "Remove extraneous dependencies (`node_modules`) for unfocused projects."
- Section "Troubleshooting": "does not provide pre-built binaries for the Alpine target, so installing the Node.js toolchain will fail." (about moon's integrated Node toolchain on `node:alpine`)
- Mismatch seen: the guide on the default branch copies `./.moon/docker/workspace`; moon 2.6.10 `moon docker scaffold` wrote `.moon/docker/configs` and `.moon/docker/sources`. The workspace config key in the same file set is `docker.scaffold.configsPhaseGlobs` (2.6.10 rejected `include`: "unknown field `include`, expected `configsPhaseGlobs` or `sourcesPhaseGlobs`"). The guide is probably for a newer major than 2.6.10 (unverified).
- Used for: moon Dockerfile and config lines.

## moon: toolchain config (Go)

- URL: moonrepo/moon `website/docs/config/toolchain.mdx`, section "Go"
- "Run `moon toolchain info go` for all available settings." The output of that command (moon 2.6.10, run locally) lists `workspaces: bool` ("Support Go workspaces by locating and parsing `go.work` and `go.work.sum` files.") and `inferRelationships: bool`.
- Used for: Go as a native toolchain in moon.

## Docker: GitHub Actions cache backend

- URL: https://docs.docker.com/build/cache/backends/gha (fetched as `.md`)
- "This is the recommended cache to use inside your GitHub Actions workflows, as long as your use case falls within the [size and usage limits set by GitHub]"
- Example: `cache-from: type=gha` and `cache-to: type=gha,mode=max`.
- Used for: buildx cache lines in `ci.yml`.

## docker/build-push-action README

- URL: https://raw.githubusercontent.com/docker/build-push-action/master/README.md
- Inputs table: "`cache-from` | List | List of [external cache sources](...) (e.g., `type=local,src=path/to/dir`)" and "`cache-to` | List | List of [cache export destinations](...)".
- Used for: step inputs in `ci.yml`. Action versions came from the GitHub releases API on 2026-12-19: build-push-action v7.4.0, checkout v7.0.1, setup-node v7.2.0, setup-go v7.1.0, pnpm/action-setup v6.1.1, setup-buildx-action v4.4.1, login-action v4.8.0, metadata-action v6.2.0, cache v6.1.0.

## GitHub Docs: Container registry (ghcr.io)

- URL: https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry
- "Using the CLI for your container type, sign in to the Container registry service at ghcr.io."
- "GITHUB_TOKEN to publish packages associated with the workflow repository." (publishing section)
- Used for: login step and `packages: write` permission.

## actionlint

- URL: https://raw.githubusercontent.com/rhysd/actionlint/main/README.md; image `rhysd/actionlint:latest`, reported `1.7.12`.
- Used for: workflow lint (`docker run rhysd/actionlint .github/workflows/ci.yml`, exit 0). Negative test: a renamed matrix key gave `property "dbtype" is not defined in object type {db_type: string}`.

## openapi-typescript: maintenance mode

- URL: https://github.com/openapi-ts/openapi-typescript/issues/2874 (title "openapi-typescript in maintenance mode", user `drwpow`, created 2026-09-19, read with `gh api`)
- "**openapi-typescript is in maintenance mode and won’t be getting any more updates.** Please migrate to another project."
- "As of **Sep 19, 2026** (this post), this project will not receive updates."
- README of the repo (main, `gh api`): "This project is in maintenance mode and is no longer receiving future updates. Published versions will continue to work indefinitely."
- Docs site banner (https://openapi-ts.dev/introduction): "⚠️ OpenAPI TypeScript is in maintenance mode."
- Same repo `packages/`: `openapi-fetch`, `openapi-metadata`, `openapi-react-query`, `openapi-typescript-helpers`, `openapi-typescript`, `swr-openapi`.
- Used for: the main finding about the OpenAPI client option.

## npm registry (versions and dates, 2026-12-19)

- `npm view <pkg> version`: turbo 2.11.17, nx 24.1.1, @moonrepo/cli 2.6.10, vite 8.4.4, react 19.3.1, react-router 8.5.5, @tanstack/react-router 1.171.0 (router-plugin 1.170.1), @tanstack/react-query 5.108.9, openapi-typescript 7.13.0, openapi-fetch 0.17.0 (modified 2026-06-15), openapi-react-query 0.5.4, vitest 5.1.2, jest 30.5.2, ts-jest 29.4.15, testcontainers and @testcontainers/mongodb 12.2.3, @playwright/test 1.66.1, hono 5.0.3, @hono/node-server 2.1.13, tailwindcss 4.3.5, shadcn 4.24.1, orval 8.54.0, @hey-api/openapi-ts 0.99.0 (modified 2026-09-30), typescript latest 7.1.2.
- `npm view openapi-typescript peerDependencies`: `{"typescript":"^5.x"}`; `npm view ts-jest peerDependencies`: `"typescript":">=4.3<7"`; `npm view @nx/js peerDependencies`: `"typescript":"^5.8.0||^6.0.0"`. Used for: why the skeleton pins TypeScript 5.9.3.

## React Router and TanStack Router install docs

- https://reactrouter.com/start/data/installation: `import { createBrowserRouter } from "react-router";` (library "data mode").
- https://tanstack.com/router/latest/docs/framework/react/installation/with-vite: "Please make sure that '@tanstack/router-plugin' is passed before '@vitejs/plugin-react'" with `tanstackRouter({ target: 'react', autoCodeSplitting: true })`.
- Used for: the two web variants.

## shadcn/ui: Vite installation

- URL: https://ui.shadcn.com/docs/installation/vite
- Command shown: `npx shadcn@latest init --preset [CODE] --template vite`.
- Used for: init check in both web variants (run with `-t vite -b radix -p nova`).

## Jest ESM and Vitest guide

- https://jestjs.io/docs/ecmascript-modules: "Jest ships with experimental support for ECMAScript Modules (ESM). The implementation may have bugs and lack features." and "Execute `node` with `--experimental-vm-modules`, e.g. `NODE_OPTIONS="$NODE_OPTIONS --experimental-vm-modules" npx jest`".
- https://vitest.dev/guide/ : read for the CLI; no claim taken from it beyond `vitest run`.
- Used for: the Jest ESM config cost.

## Playwright: web server

- URL: https://playwright.dev/docs/test-webserver
- "Playwright comes with a `webServer` option in the config file which gives you the ability to launch a local dev server before running your tests."
- Used for: e2e config.

## Testcontainers

- Go: https://golang.testcontainers.org/modules/mongodb/ : "The WithReplicaSet functional option configures the container to run a single-node MongoDB replica set named rs. The MongoDB container will wait until the replica set is ready." (the doc says `rs`; I passed `rs0`, which also worked).
- Node: https://node.testcontainers.org/modules/mongodb/ : `MongoDBContainer` is documented; the fetched text has no line with the word "replica" (searched). `MongoDBContainer` (v12.2.3) starts a replica set by default per the package; this was verified by running it, not by the page (inferred).
- Used for: DB matrix in tests.

## Go workspaces

- URL: https://go.dev/ref/mod#workspaces : "It is generally inadvisable to commit go.work files into version control" (cited from structure.md; the page was refetched on 2026-12-19, line present).
- Used for: `go.work` in the skeleton.

## Local repo documents (not remeasured)

- `docs/research/repo-health.md` rows for vercel/turborepo, nrwl/nx, moonrepo/moon, pnpm/pnpm, vitejs/vite, remix-run/react-router, TanStack/router, TanStack/query, openapi-ts/openapi-typescript, orval-labs/orval, vitest-dev/vitest, jestjs/jest, testcontainers/testcontainers-node and -go, microsoft/playwright. Quoted in the report, section 4.
- `docs/research/mcp-apidocs.md` section 3.3: the drift command `./drift.sh <option>` and the TS2353 result for a renamed request field. Reused for the CI drift step.
