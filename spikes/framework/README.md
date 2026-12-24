# Framework spikes (backend language and framework)

Run date 2026-12-19. Report: `docs/research/framework.md`. Results: `results/framework-2026-12-19.json`.

Always first: `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH` (Homebrew node is broken). Go 1.27.5.

## Layout

- `contract/` language-neutral HTTP contract: `CONTRACT.md` and `contract.test.mjs` (node:test + fetch, `BASE_URL`).
- `db/` `up.sh` starts the spike Postgres (`fw-pg`, postgres:17, 2 CPUs, 2 GB, host port 55433) and loads `schema.sql` + `seed.sql`; `reset.sh` reloads them.
- `ts/<name>/` express, fastify, hono, nest-express, nest-fastify, adonis. Each is its own npm project.
- `go/<name>/` nethttp, chi, echo, gin, fiber. Each is its own Go module.
- `bench/` `run.mjs` (resumable load harness), `coldstart.mjs`, `launcher/` (Go launcher used under hyperfine), `cluster.mjs`, `codesize.mjs`, `claims.py` (verifies doc quotes), `aggregate.mjs`.

## Build

```sh
# TS (express, fastify, hono, nest-express, nest-fastify): npm ci && npx tsc -p .   (TypeScript 7.1.2)
# Adonis: cd ts/adonis && npm ci && node ace build && cd build && npm ci --omit=dev
# Go: cd go/<name> && go build -o server .
# launcher: cd bench/launcher && go build -o launcher .
```

## Contract suite (one server at a time, rate limit ON, fresh 10 s window)

```sh
db/up.sh
PORT=3101 node ts/express/dist/server.js &       # or: go/chi/server, node ts/nest-fastify/dist/main.js ...
BASE_URL=http://127.0.0.1:3101 node --test contract/contract.test.mjs
```

Adonis run command: `cd ts/adonis/build && NODE_ENV=production HOST=127.0.0.1 LOG_LEVEL=silent APP_KEY=<32 chars> APP_URL=http://127.0.0.1:3101 LIMITER_STORE=memory PORT=3101 node bin/server.js`.

## Benchmarks

```sh
cd bench && npm ci
sh -c 'ulimit -n 65536; node run.mjs --configs ts-express,go-nethttp'      # resumable: skips cells that have raw/<config>/<endpoint>-c<N>.json
sh -c 'ulimit -n 65536; node run.mjs --configs ts-fastify-cluster4'        # 4 cluster workers (cluster.mjs)
node coldstart.mjs                                                          # hyperfine, 10 runs
node codesize.mjs                                                           # code size and dependency counts
python3 -I claims.py                                                        # re-verify doc quotes (needs /tmp/docs* fetched, see sources file)
node aggregate.mjs                                                          # writes results/framework-<date>.json, prints tables
```

The servers run with `RATE_LIMIT=off` during the benchmark. Raw per-cell files are git-ignored (`bench/raw/`); the aggregate JSON is committed.
