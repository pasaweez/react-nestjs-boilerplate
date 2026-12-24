# tooling spikes (area: monorepo, frontend, testing, CI, containers)

Report: `docs/research/tooling.md`. Sources: `docs/research/sources/tooling.md`. Run date 2026-12-19/20, Mac M3, Docker 29.1.3 (8 CPUs, 8 GB), other agents were running at the same time (load average 10 to 60), so every timing is indicative.

Setup for every command: `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH` (Homebrew node is broken). pnpm is `corepack pnpm` (11.25.0). Ports 56500-56599, containers `tool-*`.

## Layout

- `mono/` one skeleton: `apps/{web,api,worker,mcp,api-go}`, `packages/{contracts,db}`, `go.work`. Three tool configs sit side by side over it: `turbo.json`, `nx.json` (+ nx targets in `apps/api/package.json`), `.moon/` + `moon.yml` files.
- `mk-base.sh`, `mk-web.sh`: generators used to write the skeleton (kept for the record; the output is committed).
- `frontend/tsr/`: the same 3-page web app with TanStack Router (the React Router version is `mono/apps/web`).
- `clients/{fetch,orval,heyapi}/`: three OpenAPI client generators over `mono/packages/contracts/spec/openapi.yaml`.
- `bench/`: benchmark scripts. `results/*.json`: summary numbers. `results/raw/` is gitignored.
- `docs-cache/`: fetched docs (read-only evidence). `bench/quotes.py`, `bench/quotes2.py` print the quote lines.

## Rerun

```
cd spikes/tooling
(cd mono && corepack pnpm install) && (cd frontend/tsr && corepack pnpm install)
node bench/frontend.mjs 5          # Vite dev start, build, bundle gzip: RR vs TanStack Router
node bench/monorepo.mjs 5          # turbo vs nx vs moon: cold, cached, affected (needs a git repo; edits and reverts two files)
node bench/testrunners.mjs 5       # Vitest vs Jest, SQLite and Mongo (Testcontainers; container tool-mongo-ts on 56520)
WATCH_ONLY=1 node bench/testrunners.mjs 5   # watch-mode start only
node bench/clients.mjs             # openapi-typescript+openapi-fetch vs orval vs hey-api (run pnpm install in each clients/* first)
node bench/dockerbuild.mjs 5       # docker build of the api image per tool prune step (cold, web change, api change)
bench/imgsize.sh tool-api-turbo    # unpacked size, docker save tar, gzip of the tar
# Go test with Testcontainers (container tool-mongo-go on 56521):
(cd mono/apps/api-go && TESTCONTAINERS_RYUK_DISABLED=true go test -count=1 ./...)
# Playwright e2e (installs chromium once): (cd mono/apps/web && corepack pnpm exec playwright install chromium && corepack pnpm e2e)
# Workflow lint (act is not installed):
docker run --rm --name tool-actionlint -v "$PWD/mono":/repo -w /repo rhysd/actionlint:latest .github/workflows/ci.yml
```

Run `git checkout` on `mono/` if a benchmark is interrupted: `bench/monorepo.mjs` and `bench/dockerbuild.mjs` append a comment line to `apps/web/src/pages/Areas.tsx`, `apps/api/src/app.ts` and edit `packages/contracts/spec/openapi.yaml`.

## Notes

- `TESTCONTAINERS_RYUK_DISABLED=true` is set because the Ryuk reaper uses a random port and container name; the tests stop their own containers.
- Docker images are named `tool-*`. Remove with `docker rm -f` / `docker rmi` (the final step of the run did this).
