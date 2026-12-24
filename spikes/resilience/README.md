# resilience spikes (Quake Watch: USGS feed call fails)

Case: `getRecentQuakes(minMag)` -> fake USGS feed through Toxiproxy. 2 s timeout, 3 retries (exp backoff + jitter, timeout/reset/5xx only), breaker (5 failures, 30 s), Redis cache-aside (fresh 60 s, serve stale on failure), typed errors -> 503 UPSTREAM_TIMEOUT / 502 UPSTREAM_ERROR / 502 UPSTREAM_BAD_DATA, GeoJSON validated at the boundary.

Layout
- `fixture/all_hour.geojson`: real USGS copy, fetched 2026-12-19T14:23:12Z.
- `harness/fake-usgs.mjs`: fake feed on :56201 (modes ok, s503, s404, badjson, badshape; delay). `harness/run-scenarios.mjs`: black-box runner (11 scenarios per variant).
- `go/`: Go module. `HTTPLIB=retryablehttp|failsafe`, `CACHELIB=goredis|rueidis`, `SINGLEFLIGHT=0|1`.
- `ts/`: `node src/main.ts <exceptions|neverthrow|effect>`; `HTTPLIB=fetch|ky`, `CACHELIB=ioredis|noderedis`, `SINGLEFLIGHT=0|1`. Node 24 strips types, no build step. `npx tsc --noEmit` type-checks.
- `compile-check/run.sh`: leaves one error path unhandled in scratch copies, records compiler messages. Output: `results/compile-check.txt`.
- `results/scenarios-final-2026-12-19.json`: final run, all 9 variants.

Versions (2026-12-19): Go 1.27.5; go-retryablehttp v0.7.8, failsafe-go v0.9.8, go-redis v9.24.1, rueidis v1.0.81, x/sync v0.25.0. Node 24.20.0; TypeScript 7.1.2, neverthrow 8.2.0, effect 4.2.1, cockatiel 4.0.0, ky 2.3.0, ioredis 6.2.0, redis (node-redis) 6.4.0. Images: redis:8, ghcr.io/shopify/toxiproxy:latest.

Rerun (ports 56200-56299 only)
```
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd spikes/resilience
docker run -d --name res-redis -p 127.0.0.1:56220:6379 redis:8
docker run -d --name res-toxiproxy -p 127.0.0.1:56210:8474 -p 127.0.0.1:56211:56211 ghcr.io/shopify/toxiproxy
curl -XPOST localhost:56210/proxies -d '{"name":"usgs","listen":"0.0.0.0:56211","upstream":"host.docker.internal:56201","enabled":true}'
node harness/fake-usgs.mjs &                       # :56201
(cd ts && npm install)
go build -C go -o /tmp/res-go .
node harness/run-scenarios.mjs all                 # or one variant: node harness/run-scenarios.mjs ts-effect [scenario,...]
bash compile-check/run.sh
docker rm -f res-redis res-toxiproxy
```
Variants: go-rh-goredis, go-rh-rueidis, go-fs-goredis, go-fs-rueidis, ts-exc-fetch-ioredis, ts-exc-ky-ioredis, ts-exc-fetch-noderedis, ts-neverthrow, ts-effect.

## Added 2026-12-20: axios variants (report `docs/research/http-client.md`)
- `ts/src/http-axios.ts` (axios 1.22.0 + axios-retry 4.5.0 + cockatiel, `HTTPLIB=axios` or `axios-fetch`), `ts/src/http-nestaxios.ts` (`HTTPLIB=nest-axios`, @nestjs/axios 12.0.2), `ts/src/errors.ts` (typed errors moved out of `exceptions.ts`).
- Harness env: `PORT_OFFSET=1000 CONT_PREFIX=hc` shifts ports to 57xxx and containers to `hc-*`; `FAKE_PORT=57201` for `harness/fake-usgs.mjs`. Defaults reproduce the old ports.
- New variants: ts-exc-axios-ioredis, ts-exc-axiosfetch-ioredis, ts-exc-nestaxios-ioredis. `AXIOS_DEFAULTS=1 AXIOS_TIMEOUT=2000 AXIOS_RETRY_TIMEOUTS=1 AXIOS_RESET=1` build the library-defaults probes.
- `bundle-size/`: `npm install`, then `npx esbuild <x>.ts --bundle --minify --platform=browser --format=esm --outfile=out/<x>.min.js`.
- `harness/collect-http-client.py` writes `results/http-client.json` in the repo root.

## Added 2026-12-20 (second session): @nestjs/http-client 1.0.0 (report section "## @nestjs/http-client")
- `ts/src/http-nesthc.ts` (`HTTPLIB=nest-http-client`; `NESTHC_MODE=defaults|timeout` build the library-defaults probes), `ts/src/probe-nesthc.ts` (`cd ts && node src/probe-nesthc.ts`, local server on 57390), `harness/collect-nesthc.py` (adds key `nestjs_http_client` to `results/http-client.json`).
- Variant name `ts-exc-nesthc-ioredis`. Ports 57300-57399: `PORT_OFFSET=1100 CONT_PREFIX=hc2`, fake feed `FAKE_PORT=57301`, Toxiproxy API 57310 / proxy 57311, Redis 57320.
