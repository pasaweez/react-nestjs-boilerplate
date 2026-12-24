# router spikes (React Router framework mode, file routes, `ssr: false` vs TanStack Router file routes)

Report: `docs/research/router.md`. Sources: `docs/research/sources/router.md`. Run 2026-12-20, Mac M3 (8 cores), other agents on the machine (load average 17 to 28 during the bench), so timings are indicative.

Setup for every command: `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH`; pnpm is `corepack pnpm`. Ports: mock API 56601, RR dev 56611, TSR dev 56612, static prod servers 56621/56622.

## Layout

- `shared/`: `spec/openapi.yaml` (5 endpoints), `mock/server.mjs` (mock API; password `secret` logs in), orval 8.54.0 config (`client: react-query`, fetch, custom mutator), the four page components in `src/pages/`. `sync.sh` copies `shared/src` into `rr/app/shared` and `tsr/src/shared` (the copies are committed, edit `shared/` and rerun `sync.sh`).
- `rr/`: React Router 8.5.5 framework mode, `ssr: false`, `flatRoutes()` from `@react-router/fs-routes`.
- `tsr/`: TanStack Router 1.171.0, file routes, `autoCodeSplitting`.
- `bench/`: `bench.mjs` (interleaved build, tsc, dev start, HMR, bundle), `typesafety.mjs`, `e2e.mjs`, `initial-load.mjs`, `guard-requests.mjs`, `structure.sh`, `static.mjs`.
- `results/`: `typesafety.json`, `initial-load.jsonl`, `bench.log`, `versions.json`, `rr-_app.clientLoader-variant.tsx.txt` (the first protected-route variant).

## Rerun

```
cd spikes/router
(cd shared && corepack pnpm install && corepack pnpm gen)
./sync.sh
for d in rr tsr bench; do (cd $d && corepack pnpm install); done
node shared/mock/server.mjs &                  # mock API on 56601
node bench/bench.mjs 5                         # 1 warm-up + 5 interleaved runs, writes ../../../results/router-2026-12-20.json (repo-level results dir)
node bench/typesafety.mjs                      # edits one file per case, runs tsc, restores; writes results/typesafety.json
bash bench/structure.sh                        # trees, line counts, generated files
# behaviour check on the dev servers (start them first) or on the prod builds:
(cd rr && corepack pnpm dev &) ; (cd tsr && corepack pnpm dev &)
node bench/e2e.mjs http://127.0.0.1:56611 ; node bench/e2e.mjs http://127.0.0.1:56612
node bench/static.mjs rr/build/client 56621 & node bench/static.mjs tsr/dist 56622 &
node bench/initial-load.mjs http://127.0.0.1:56621 ; node bench/guard-requests.mjs http://127.0.0.1:56621
```

Stop only what you started (`kill` the PIDs). `bench.mjs` refuses to run when port 56611 or 56612 is taken.

## Notes

- shadcn: `npx shadcn@4.24.1 init -t react-router -b radix -p nova -y --no-monorepo -c .` in `rr/`, `-t vite` in `tsr/`, then `add card input label badge -y`.
- `pnpm-workspace.yaml` has `allowBuilds: esbuild: true` (pnpm 11 blocks the esbuild postinstall otherwise) and the `minimumReleaseAgeExclude` lines for the fresh query-core release.
- `bench.mjs` first crashed with `setTypeOfService EINVAL` when `fetch` hit a server that was just starting; it now polls with `node:http`.
