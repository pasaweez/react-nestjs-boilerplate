# HTTP client: axios added to the resilience comparison

Run date 2026-12-20. Extends `docs/research/resilience.md` (fetch + cockatiel, ky + cockatiel; run 2026-12-19). Raw numbers: `results/http-client.json`. Spike: `spikes/resilience/` (new files `ts/src/http-axios.ts`, `ts/src/http-nestaxios.ts`, `ts/src/errors.ts`, `bundle-size/`, `harness/collect-http-client.py`). Why now: the owner normally uses axios and asked why ky and cockatiel were tested instead. This report measures axios on the same case. It makes no pick.

## 1. Question and candidates

Question: on the USGS-feed case (2 s timeout, 3 retries with backoff on timeout/reset/5xx only, breaker after 5 failures for 30 s, Redis cache-aside with stale, single-flight), what does axios need, compared with fetch and ky?

| Variant | HTTP / retry / breaker | Versions |
|---|---|---|
| ts-exc-fetch-ioredis (existing) | fetch + `AbortSignal.timeout` + cockatiel retry and breaker | cockatiel 4.0.0 |
| ts-exc-ky-ioredis (existing) | ky built-in retry/timeout + cockatiel breaker | ky 2.3.0 |
| ts-exc-axios-ioredis (new, a) | axios default Node `http` adapter + axios-retry + cockatiel breaker | axios 1.22.0, axios-retry 4.5.0 |
| ts-exc-axiosfetch-ioredis (new, a2) | same with `adapter: 'fetch'` | same |
| ts-exc-nestaxios-ioredis (new, b) | `@nestjs/axios` `HttpService` + rxjs `retry` + cockatiel breaker | @nestjs/axios 12.0.2, rxjs 7.8.2, @nestjs/common 12.7.3 |

Same everything else: Node 24.20.0, exceptions error style, ioredis 6.2.0, redis:8, `ghcr.io/shopify/toxiproxy:latest` (image id 5d3dae09bc18), same fake feed and harness. All versions are the npm `latest` on 2026-12-20.

## 2. Method

- Same black-box runner `harness/run-scenarios.mjs`: 26 checks per variant (happy, latency 3 s toxic, `reset_peer`, 5xx, 4xx, bad JSON/shape, stale on 5xx and timeout, breaker with half-open, Redis down/up/boot, stampede with single-flight off and on, 3 repetitions each).
- Harness changes: `PORT_OFFSET` and `CONT_PREFIX` env vars (ports 57200-57299, containers `hc-redis`, `hc-toxiproxy`; fake feed on 57201 via `FAKE_PORT`), 3 new variant entries. Default values leave the old runs unchanged.
- I reran fetch and ky in the same session, so all five rows come from one machine state: `results/http-client-axios-run.json`, `results/http-client-fetch-ky-rerun.json`.
- Flag probes (what each non-default setting does): `AXIOS_DEFAULTS=1` build, `results/http-client-axios-defaults-only.json`, plus 3 latency runs listed in 3.2.
- Docker: 8 CPUs, about 8 GB. Containers stopped and removed after the run (none named `hc-*` remain, nothing listening on 57200-57299).
- Rerun: `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH; cd spikes/resilience; (cd ts && npm install)`, start `hc-redis` (57220) and `hc-toxiproxy` (API 57210, proxy `usgs` listening 57211 to `host.docker.internal:57201`), `FAKE_PORT=57201 node harness/fake-usgs.mjs &`, then `PORT_OFFSET=1000 CONT_PREFIX=hc node harness/run-scenarios.mjs ts-exc-axios-ioredis,ts-exc-axiosfetch-ioredis,ts-exc-nestaxios-ioredis,ts-exc-fetch-ioredis,ts-exc-ky-ioredis`. Bundles: `bundle-size/` (`npm install`, then esbuild commands in 3.4). Advisories and health: 3.5 and 4.

## 3. Results

### 3.1 Checks (one run per variant, stampede 3 runs)

| Variant | Checks passed | Latency-toxic call (4 x 2 s + backoff) | Redis back, cache working again | Stampede, single-flight on (3 runs) | Stampede, single-flight off, upstream calls (3 runs) |
|---|---|---|---|---|---|
| fetch + cockatiel | 26/26 | 8372 ms | 568 ms | 1, 1, 1 call; all 200 | 100, 100, 100; all 200 |
| ky + cockatiel | 26/26 | 8326 ms | 405 ms | 1, 1, 1; all 200 | 77, 100, 100; all 200 |
| axios + axios-retry + cockatiel | 26/26 | 9701 ms | 1002 ms | 1, 1, 1; all 200 | 99 (47 x 200, 53 x 502), 53 (48 x 200, 52 x 502), 100 (all 200) |
| axios, fetch adapter | 26/26 | 9629 ms | 1107 ms | 1, 1, 1; all 200 | 88, 87 (all 200), 70 (10 x 502) |
| @nestjs/axios + rxjs + cockatiel | 26/26 | 8664 ms | 305 ms | 1, 1, 1; all 200 | 100, 100, 100; all 200 |

Every per-toxic check passed for all five: latency (503 `UPSTREAM_TIMEOUT`, 4 attempts), `reset_peer` (502, 4 attempts), 5xx (4 upstream calls), 4xx (1 call), bad JSON and bad shape (1 call each, 502 `UPSTREAM_BAD_DATA`), stale on 5xx and timeout, breaker (opens at call 5, fails fast under 100 ms, half-open closes), Redis down, up and boot.

Notes on the numbers:
- Latency: the case fixes 4 attempts x 2 s = 8 s. The extra 0.3 to 1.3 s for axios is backoff: axios-retry `exponentialDelay` waits 200, 400, 800 ms plus up to 20% (retry numbers start at 1 in the source), about 1.4 to 1.7 s in total. ky's configured delay is 100, 200, 400 ms with jitter, and cockatiel's decorrelated jitter is not the same curve (I did not sum them). This is a choice of delay function, not a speed difference between clients.
- Redis recovery times come from the ioredis reconnect strategy and a poll loop in the runner (250 ms steps), one run each. The 305 to 1107 ms spread is not a client property. Do not read it as one.
- Stampede with single-flight off: the 502s in 2 of 3 axios runs and 1 of 3 axios-fetch runs have the same cause the earlier report found (a few of the 100 simultaneous connections took over 2 s, timeouts counted as breaker failures, breaker opened). fetch and ky did not show it this time; it appeared in 6 of 27 earlier runs across variants. With n=3 I cannot say axios is more prone. Single-flight on: 1 upstream call in 15 of 15 runs, all 200.
- axios fetch adapter and Node: `adapter: 'fetch'` passed everything, but 'http' is the default in Node. axios README: "By default, Axios uses it when the `xhr` and `http` adapters are not available in the build or not supported by the environment." In my runs, the timeout error code from both adapters mapped to a timeout (`ECONNABORTED` or `ETIMEDOUT`), so one `isTimeout` check covered both. Bundle size is not smaller with `adapter: 'fetch'` (3.4), because the other adapters stay in the bundle.

### 3.2 Non-default flags each client needed

axios + axios-retry (checked by running a defaults-only client, `results/http-client-axios-defaults-only.json`, and 3 probes):
| Setting | Library default | Observed with default | Needed value |
|---|---|---|---|
| axios `timeout` | `0` (no timeout) | latency toxic of 3 s returned 200 after 3091 ms, 1 attempt, check failed (8/9 checks passed in that run) | `timeout: 2000` |
| axios-retry `retryCondition` | `isNetworkOrIdempotentRequestError` (network errors, and 5xx on GET/HEAD/OPTIONS/PUT/DELETE; excludes `ECONNABORTED`) | with `timeout: 2000` and defaults: 503 after 2142 ms, 1 attempt, no retry on timeout | custom predicate that includes timeouts and 5xx only (spike: `retryable`) |
| axios-retry `shouldResetTimeout` | `false` | with timeouts retried but this left false: 2029 ms, 1 attempt. README: "Unless `shouldResetTimeout` is set, the plugin interprets the request timeout as a global value, so it is not used for each retry but for the whole request lifecycle." | `true` for a per-attempt 2 s |
| axios-retry `retryDelay` | `noDelay` (0 ms) | not run alone; the README states "By default there is no delay between retries." | `exponentialDelay` (no jitter option; adds 0-20% of the delay) |
| axios-retry `retries` | 3 | 4 calls total, matches the case | default |
| axios `responseType` | JSON auto-parse | bad JSON: not run on default; I set `'text'` so the same `UpstreamBadData` path validates the body | `'text'` (my choice, to keep one validation path) |
| axios `validateStatus` | 2xx resolves, others reject | 4xx and 5xx arrive as `AxiosError` with `.response`; spike maps to `UpstreamStatus` | default is fine |
| breaker | none in axios or axios-retry | not provided | cockatiel breaker inside a custom `adapter` function, so each attempt is counted (same trick as ky's `fetch` option) |

@nestjs/axios: `HttpService` is `axios` plus rxjs. No retry, timeout or breaker of its own. I used rxjs `retry({ count: 3, delay })` for retry, axios `timeout: 2000`, and the same cockatiel adapter wrapper. Needs `firstValueFrom` to get a Promise.

ky (from the earlier report): `retryOnTimeout` default false, `jitter` default undefined, both set. fetch + cockatiel: none beyond `AbortSignal.timeout`.

### 3.3 Code size (non-blank, non-comment lines of the HTTP client part, counted by `collect-http-client.py`)

| Variant | Lines | Notes |
|---|---|---|
| fetch + cockatiel | 16 | attempt with error mapping, retry + breaker policy, wrapper |
| ky + cockatiel | 14 | client config with breaker in `fetch`, error mapping |
| axios + axios-retry + cockatiel | 30 | `http-axios.ts` without the spike-only defaults block (36 with it); includes `retryable`, `makeAxios`, `mapAxiosError`, wrapper |
| @nestjs/axios + rxjs + cockatiel | 20 | `http-nestaxios.ts`; it also imports `retryable` and `mapAxiosError` from the axios file (not counted twice) |

Lines are not a quality measure. The axios count is higher mainly because the error mapper is separate and `retryable` has to rebuild what axios-retry excludes by default.

### 3.4 Install size and bundle size (tiny "GET with 2 s timeout and 3 retries")

Install, `npm install --ignore-scripts <pkg>` in an empty directory, `du -sk node_modules`:

| Package | node_modules | Packages | npm unpacked size |
|---|---|---|---|
| ky 2.3.0 | 848 KB | 1 | 605,752 B |
| axios 1.22.0 | 4,216 KB | 26 | 2,301,821 B |
| axios 1.22.0 + axios-retry 4.5.0 | 4,292 KB | 28 | + 33,567 B |
| cockatiel 4.0.0 | 512 KB | 1 | 262,069 B |
| @nestjs/axios 12.0.2 | 19,108 KB | 50 | 18,197 B (npm 11 also installs its peers @nestjs/common and rxjs, plus axios) |

axios runtime dependencies from `npm view axios@1.22.0 dependencies`: form-data, follow-redirects, https-proxy-agent. ky: none. axios-retry: is-retry-allowed. Install size matters for the server only through disk and supply chain surface; for the browser it does not.

Bundle, esbuild 0.28.2, `--bundle --minify --platform=browser --format=esm`, gzip -9 (`bundle-size/*.ts` and `out/`):

| Client | Minified | Gzip |
|---|---|---|
| fetch (hand-written retry loop, 12 lines) | 288 B | 231 B |
| ky (timeout + retry config) | 31,220 B | 10,999 B |
| axios + axios-retry (timeout + retry config) | 64,002 B | 24,158 B |
| axios alone, no retry | 59,648 B | 22,571 B |
| ky alone, no retry | 31,070 B | 10,941 B |

The fetch row has no breaker, jitter or `Retry-After`; the loop is the minimum to match "GET with timeout and retry". Whether the browser needs axios at all depends on orval (section 6). I did not measure a bundle with the Node `http` adapter; esbuild with `--platform=browser` drops it.

### 3.5 Security advisories (GitHub, fetched 2026-12-20)

Calls: `gh api /repos/<repo>/security-advisories --paginate` and `gh api "/advisories?ecosystem=npm&affects=<pkg>"`, saved in `spikes/resilience/results/raw/` (gitignored). Full list with ids, dates, severity, ranges and summaries: `results/http-client.json` under `advisories.axios` (83 unique ids).

| Package | Repo advisories API | Global advisory DB (npm) |
|---|---|---|
| axios | 68 published | 66 (reviewed), 83 ids in the union of both |
| ky | 0 | 0 |
| cockatiel | 0 | 0 |
| axios-retry | 0 | 0 |
| @nestjs/axios | 0 | 0 |

axios, 83 advisories by year: 2019 1, 2021 2, 2023 1, 2024 1, 2025 3, 2026 75. By severity: high 35, medium 45, low 3. Almost all are in the HTTP and proxy path, prototype pollution gadgets, and body or redirect limits. Examples (id, date, severity, one line):
- GHSA-fw8c-xr5c-95f9, 2026-03-31, critical, "Malware in axios" (see supply-chain below).
- GHSA-3p68-rc4w-qgx5, 2026-04-09, medium, NO_PROXY hostname normalization bypass leads to SSRF (fixed 1.15.0).
- GHSA-q8qp-cvcw-x6jj, 2026-05-05, high, prototype pollution read-side gadgets in the HTTP adapter allow credential injection (fixed 1.15.2).
- GHSA-35jp-ww65-95wh, 2026-05-29, high, full MITM via prototype pollution gadget in `config.proxy` (fixed 1.16.0).
- GHSA-542g-h47m-68v8, 2026-09-30, high, DoS via unhandled 'error' event in HTTP/2 session init (fixed 1.20.0). 12 more filed that day against 1.x < 1.20.0.
- GHSA-g987-ghpm-49w8, 2026-11-24, high, NO_PROXY entries do not match equivalent IDN and IPv6 host forms (fixed 0.35.0 on the 0.x line; this one is 0.x only).
- GHSA-pf25-585g-9hp2 and 6 more, 2026-11-28, patched in 1.21.0.
- GHSA-5gxj-9r28-x6r4, 2026-11-28, medium, uppercase data URLs bypass the fetch response-size check. Range `>=1.16.0` with no patched version listed. The version I tested, 1.22.0, is inside that range (I read the range from the repo advisory API; I did not test the exploit).
Other than that one, every advisory I read has a patched version at or below 1.21.0, so 1.22.0 is outside their ranges (checked by reading `vulnerable_version_range`, not by running scanners).

Supply chain. Incident found, primary sources:
- GitHub global advisory GHSA-fw8c-xr5c-95f9, published 2026-03-31, severity critical, affected `= 1.14.1` and `= 0.30.4`. Text: "Any computer that has this package installed or running should be considered fully compromised. All secrets and keys stored on that computer should be rotated immediately from a different computer."
- Maintainer post-mortem, axios issue #10636 (opened 2026-04-02 by the lead maintainer): "On March 31, 2026, two malicious versions of axios (1.14.1 and 0.30.4) were published to the npm registry through my compromised account. Both versions injected a dependency called `plain-crypto-js@4.2.1` that installed a remote access trojan on macOS, Windows, and Linux." and "The malicious versions were live for about 3 hours before being removed." Cause: "The attacker gained access to the lead maintainer's PC through a targeted social engineering campaign and RAT malware." Fixes listed: "Immutable release setup", "Proper adoption of OIDC flow for publishing".
- npm registry `time`: 1.14.1 published 2026-03-31T00:21:58Z, 0.30.4 at 2026-03-31T01:00:57Z; both versions now return 404 from `npm view`.
- No malware advisory appeared for ky, cockatiel, axios-retry or @nestjs/axios in the same global DB query (I only queried `affects=axios` with `type=malware`, and the other four with the general query; a malware-only query for them was not run).

### 3.6 axios-retry is archived

Found while running the repo-health script (section 4). `softonic/axios-retry` README: "This project is no longer maintained. The repository is archived and read-only: there will be no new releases, bug fixes or security updates, and issues and pull requests are closed." The README names alternatives: retry-axios ("the closest replacement"), p-retry, ky, got. npm marks 4.5.0 deprecated: "axios-retry is no longer maintained. See https://github.com/softonic/axios-retry for alternatives." Last push 2026-11-10 (GitHub API). Axios README on retry: its 1.x README has no retry section (grep of the README for "retry" found nothing). So "axios + axios-retry" is retry on an unmaintained plugin. I did not test retry-axios or p-retry. A cockatiel `retry` wrapped around `axios.get` would behave like the fetch variant (inferred, not run).

NestJS (tested in the section "@nestjs/http-client" at the end): the current Nest docs describe a new `@nestjs/http-client` package, "built on the `fetch` API that ships with Node.js", with timeouts and retries ("Retries are **on by default** ... up to 3 attempts for `GET`, `HEAD`, `OPTIONS`, `PUT`, and `DELETE`"), and say: "This package replaces the Axios-based `HttpModule` from `@nestjs/axios`, which this chapter used to describe. `@nestjs/axios` remains available." npm shows `@nestjs/http-client` 1.0.0 (modified 2026-12-04). I did not test it. Only relevant if the backend is NestJS (framework still open).

### 3.7 @nestjs/axios: does it add anything beyond axios?

One short note: no, for this case. Source read in `node_modules/@nestjs/axios/dist/http.service.js` (112 lines): `HttpService` wraps each axios method in an rxjs `Observable`, forwards an `AbortSignal` and a `CancelToken` on unsubscribe, and exposes the raw instance as `axiosRef`. `HttpModule` registers the instance for Nest DI. It adds Nest-style injection and Observable cancellation. It adds no retry, timeout, breaker or error mapping, so the 26 checks pass only with the same flags as plain axios plus rxjs `retry`. Costs: peers `@nestjs/common` and `rxjs` (19 MB node_modules with npm 11). I ran `HttpService` without the Nest DI container; module wiring was not tested. And the Nest docs now point away from it (3.6).

## 4. Repo health (script `scripts/repo-health/health.py`, same method and columns as `repo-health.md`)

Run with `--date 2026-12-19` so the window matches the earlier table (2025-12-19 to 2026-12-19). I added two lines to `scripts/repo-health/repos.txt` (area `http-client`): `axios/axios`, `softonic/axios-retry`. The script version reads `54e9f37-dirty` because of that edit. Raw: `spikes/repo-health/http-client-health.json`, embedded in `results/http-client.json` under `repo_health`. 23 GraphQL requests, 7 points.

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | OpenSSF Scorecard | Context |
|---|---|---|---|---|---|---|---|---|---|
| axios/axios | 22.6 / 313.7 (n=100+, none=58) | 71.1 / 238.6 (n=100+, none=76) | 181.7 / 997.8 (n=319)<br>completed 188.9/1013 n=312; not_planned 2/3.6 n=6; other n=1 | 1 (996/993) | 26 (rel) | 2026-12-02 | 2 (526 commits, 170 authors) | 7.4 (M:10 CR:8 V:n/a SP:10 C:n/a) | branch v1.x, 66 open issues |
| softonic/axios-retry | 7746.2 / 7746.3 (n=3, none=1) | - / - (n=1, none=1) | 1269.4 / 2673.2 (n=56)<br>completed 1/1 n=1; not_planned 1330.3/2677.2 n=55 | 4 (4/1) | 0 (tags) | none (latest tag commit 2024-08-02) | 1 (1 commits, 1 authors) | 4 (M:0 CR:4 V:n/a SP:3 C:n/a) | ARCHIVED, branch master, 0 open issues |

For comparison, from `repo-health.md` (not remeasured): sindresorhus/ky first response 3.6 / 12.3 h, 9 releases in window, latest 2026-12-09, absence factor 1; connor4312/cockatiel first response 105.6 / 171 h, 0 GitHub releases in window (npm 4.0.0 on 2026-05-26), absence factor 1, Scorecard 4.5. axios absence factor 2 means 2 people hold over 50% of the window commits. axios-retry's 55 `not_planned` issues are the closing sweep when it was archived (unverified guess; I did not check their close dates or reasons).

## 5. Interop with orval (config unchanged, quoted)

Orval docs, `output.httpClient`: "**Type:** `'fetch' | 'axios' | 'angular'` **Default:** `'fetch'`. HTTP transport used by compatible generated clients. Use `fetch` or `axios` for query clients." The orval guide "Custom Axios Instance" sets `httpClient: 'axios'` and a `mutator` (`path`, `name: 'customInstance'`) that exports `AXIOS_INSTANCE`, `customInstance`, `ErrorType = AxiosError<Error>`. So picking axios changes one config line (`httpClient: 'fetch'` to `'axios'`) in `orval.config.ts`, and a mutator is optional (needed for baseURL, interceptors, auth). Behavior change, inferred from the axios README `validateStatus` default (2xx resolves, others reject) and `docs/research/orval-query.md` (with `httpClient: 'fetch'` a 4xx resolves with `{data, status}` and `isError` stays false): with axios, 4xx would reject and `isError` would be true. I did not generate or run an axios client. orval 8.54.0 on npm.

## 6. Data favors

- Can axios meet the 26 checks? Yes. 26/26 in both adapters and via `@nestjs/axios`. With the default timeout (0) the latency check failed (200 after 3091 ms, 1 attempt).
- Setup effort: data favors fetch + cockatiel or ky + cockatiel on lines (16 and 14 vs 30 for axios, 20 for the Nest variant) and on flags. axios needed 4 non-default settings (`timeout`, `retryCondition`, `shouldResetTimeout`, `retryDelay`) and a cockatiel breaker in a custom adapter. ky needed 2 (`retryOnTimeout`, `jitter`) plus the breaker.
- Size: data favors fetch (231 B gzip) then ky (10,999 B) over axios + axios-retry (24,158 B), and install 848 KB (ky) vs 4,292 KB (axios + axios-retry). The server does not care; the browser bundle does, only if the generated client uses it.
- Retry plugin: data favors not choosing axios-retry now. It is archived and npm-deprecated (2026-11-10); a replacement was not tested.
- Security record: axios has 83 advisories (75 in 2026) and one compromised-account npm incident on 2026-03-31; ky and cockatiel have 0 advisories in both APIs. No difference in how the 26 checks behave. This says nothing about how many bugs ky or cockatiel have unreported.
- Orval: no difference in setup beyond one config line; the 4xx behavior differs (inferred).
- `@nestjs/axios`: adds DI and Observables only; no resilience features.
- Speed, memory: not measured (owner cut the speed benchmark earlier).

## 7. Not tested and limits

- Single run per variant for Redis timings; stampede 3 runs. The 502 under 100 connections without single-flight is tied to Docker Desktop on macOS and was not isolated.
- retry-axios, p-retry, got, undici, `@nestjs/http-client`: not tested. A cockatiel retry around axios: not tested.
- No exploit tests for any advisory; ranges only. No `npm audit` run on the spike lockfile (it showed "found 0 vulnerabilities" at install time for the 6 packages added, `npm install` output).
- Browser: bundles were built, not run in a browser. Axios XHR adapter behavior not tested.
- axios HTTP/2, streams, upload progress, cancel tokens, interceptors performance, proxy handling: not part of the case.
- Nest DI wiring of `HttpModule` and `@nestjs/axios` under real Nest not run.
- The earlier report's numbers for the other 4 TS and 4 Go variants are not rerun.
- Breaker is the same cockatiel `ConsecutiveBreaker(5)` in every variant, so the check compares retry/timeout/client behavior, not breakers.

## Sources (fetch date 2026-12-20)

- axios README, https://github.com/axios/axios (via `gh api repos/axios/axios/contents/README.md`). "`timeout` specifies the number of milliseconds before the request times out. If the request takes longer than `timeout`, Axios aborts it. ... `timeout: 1000, // default is `0` (no timeout)`" (Request Config). "`validateStatus: function (status) { return status >= 200 && status < 300; // default }`" (Request Config). "Axios introduced the fetch adapter in `v1.7.0`. By default, Axios uses it when the `xhr` and `http` adapters are not available in the build or not supported by the environment." (Fetch adapter). Used for: defaults and adapters.
- axios-retry README, https://github.com/softonic/axios-retry. "Unless `shouldResetTimeout` is set, the plugin interprets the request timeout as a global value, so it is not used for each retry but for the whole request lifecycle." `retryCondition` default `isNetworkOrIdempotentRequestError`: "By default, it retries if it is a network error or a 5xx error on an idempotent request (GET, HEAD, OPTIONS, PUT or DELETE)." `retryDelay`: "By default there is no delay between retries." Archive notice quoted in 3.6. Also the source `dist/esm/index.js` in the spike's `node_modules` (excludes `ECONNABORTED`). Used for: flags and status.
- GitHub advisory GHSA-fw8c-xr5c-95f9, https://github.com/advisories/GHSA-fw8c-xr5c-95f9 (API `/advisories/GHSA-fw8c-xr5c-95f9`), published 2026-03-31. Quote in 3.5.
- axios issue #10636 "Post Mortem: axios npm supply chain compromise", https://github.com/axios/axios/issues/10636. Quotes in 3.5. Also issues #10604 and #10630 (reports, 2026-03-31 and 2026-04-02).
- GitHub REST: `/repos/axios/axios/security-advisories` and `/advisories?ecosystem=npm&affects=axios`. Used for: advisory lists.
- npm registry (`npm view`): versions, `time`, deprecation text, dependencies, unpacked sizes.
- Orval docs: `docs/content/docs/reference/configuration/output.mdx` (section httpClient) and `docs/content/docs/guides/custom-axios.mdx` and `guides/basics.mdx` in https://github.com/orval-labs/orval. Quote in section 5; `basics.mdx`: "`httpClient` | Selects the request transport: `fetch` (default), `axios`, or `angular`. The available transport depends on the selected `client`."
- NestJS docs, `content/application/http-client.md` in https://github.com/nestjs/docs.nestjs.com. Quotes in 3.6.
- `@nestjs/axios` source: `dist/http.service.js`, `dist/http.module.js` in the spike's `node_modules`; README "The `HttpModule` module exposes Axios-based methods to perform HTTP requests. This library also transforms the resulting HTTP responses into Observables (from RxJS)." (https://github.com/nestjs/axios). Used for: 3.7.
- `docs/research/resilience.md`, `docs/research/repo-health.md`, `docs/research/orval-query.md` (earlier measurements, cited not remeasured).

## @nestjs/http-client

Run date 2026-12-20 (second session). Owner picked NestJS 12 + Fastify, so the official `@nestjs/http-client` 1.0.0 (section 3.6: fetch-based, retries on by default per the docs, never tested) is added as one more variant to the same harness. Raw numbers: `results/http-client.json` key `nestjs_http_client`. Spike files in `spikes/resilience/`: `ts/src/http-nesthc.ts` (variant), `ts/src/probe-nesthc.ts` (default probes and Nest test probes), `harness/collect-nesthc.py`, runs in `results/http-client-nesthc-*.json(l)`. No pick is made here.

### Method

- Variant `ts-exc-nesthc-ioredis` (`HTTPLIB=nest-http-client`): a small Nest module (`HttpClientModule.register({ baseUrl, timeout: 2000, retry: { attempts: 4, backoff: { delay: 100, maxDelay: 2000 } }, interceptors: [cockatiel breaker] })`), an injectable `FeedClient` that gets `HttpClient` by constructor injection, booted with `NestFactory.createApplicationContext`. Real Nest DI (nest common/core 12.7.3). Node 24 type stripping has no decorator syntax, so `@Module`, `@Injectable`, `@Inject` are applied as plain function calls; the runtime result is the same as the decorators.
- Same harness, same 26 checks, same fake feed and Toxiproxy (`ghcr.io/shopify/toxiproxy:latest`, image id 5d3dae09bc18), `redis:8`. Ports 57300-57399 (`PORT_OFFSET=1100`), containers `hc2-redis` and `hc2-toxiproxy`, removed after the run; the fake feed process was killed.
- fetch + cockatiel and ky + cockatiel rerun in the same session as baseline.
- Rerun: start `hc2-redis` (57320) and `hc2-toxiproxy` (API 57310, proxy `usgs` listen 57311 to `host.docker.internal:57301`), `FAKE_PORT=57301 node harness/fake-usgs.mjs &`, then `PORT_OFFSET=1100 CONT_PREFIX=hc2 node harness/run-scenarios.mjs ts-exc-nesthc-ioredis,ts-exc-fetch-ioredis,ts-exc-ky-ioredis`. Probes: `cd ts && node src/probe-nesthc.ts` (local server on 57390).

### Checks (26 per variant, stampede 3 reps per mode)

| Variant | Passed | Latency-toxic call | Redis back, cache again | Stampede, single-flight on | Stampede, single-flight off, upstream calls (statuses) |
|---|---|---|---|---|---|
| fetch + cockatiel | 26/26 | 8462 ms | 598 ms | 1, 1, 1; all 200 | 18 (17 x 200, 83 x 502), 100, 100 |
| ky + cockatiel | 26/26 | 8643 ms | 399 ms | 1, 1, 1; all 200 | 102 (66 x 200), 50 (43 x 200), 88 (75 x 200) |
| @nestjs/http-client + cockatiel | 25/26 | 8202 ms | 1088 ms | 1, 1, 1; all 200 | 98 (91 x 200), **0 (100 x 502)**, 49 (34 x 200) |

The one fail: check `stampede SINGLEFLIGHT=0` rep 2. The check passes when more than 1 upstream call is made; here the fake feed saw 0 calls and all 100 requests got 502 with the breaker message (empty), so none of the 100 simultaneous connections through Docker Desktop reached the feed and the breaker opened (inferred from the empty message and 0 hits; I did not log the underlying errors). Same pattern as section 3.1, which tied it to the 100-connection burst through Docker on macOS (not isolated there either). Evidence it is not stable: I reran only the stampede scenario twice (6 reps each, `results/http-client-nesthc-stampede-rerun1/2.json`): 0 of 12 failed (calls 64, 55, 100 and 91, 100, 100; two of those with 502s). fetch also had 83 x 502 in rep 1 of this session. With n=3 + 12, I cannot say nesthc is more or less prone than the others. All 25 other checks passed: latency (503 `UPSTREAM_TIMEOUT`, 4 attempts), `reset_peer` (4 attempts), 5xx (4 upstream calls), 4xx (1 call), bad JSON and shape (1 call each), stale, breaker (hits 4, 5, 5; fast fail 7 ms; half-open closes), Redis down, up and boot, single-flight on 1 call x 3.

Redis recovery time is the ioredis reconnect plus the runner's 250 ms poll, not a client property (same caveat as 3.1).

### Defaults (quoted from docs and source; fetched 2026-12-20)

Docs source: `content/application/http-client.md` in `nestjs/docs.nestjs.com`, fetched with `gh api repos/nestjs/docs.nestjs.com/contents/content/application/http-client.md` on 2026-12-20 (page URL https://docs.nestjs.com/application/http-client; I read the markdown, not the rendered page). Source: `spikes/resilience/ts/node_modules/@nestjs/http-client/dist/` (1.0.0).

| Question | Answer | Evidence |
|---|---|---|
| Timeout default | None. `timeout` is per attempt. | Docs line 234: "`0` means no timeout, which is the default." Source `utils/timers.util.js:1-3` (`if (!ms) return undefined`), `http-client.js:65-67` (timeout undefined unless set). Measured: default client, upstream 1.5 s: 200 after 1506 ms; harness with defaults: latency toxic returned 200 after 3060 ms, 1 attempt. |
| Retry count | 3 attempts in total (2 retries). The case needs 4, so `attempts: 4`. | `utils/retry.util.js:56-61` (`attempts: 3`). Docs line 253. Measured: defaults, 503: 3 hits; with `timeout: 2000` and defaults, latency toxic: 3 attempts, 6436 ms, check expects 4. |
| Backoff and jitter | Exponential, base 200 ms, factor 2, cap 30 s, full jitter (random in [0, ceiling]). | `retry.util.js:50-55` and `:169-182`. Measured: wait before first retry over 20 samples: min 24, median 111, max 206 ms. Options `jitter: 'full' | 'equal' | 'none'`. |
| Retry on timeout | Yes. | Docs line 256 ("per-attempt timeouts"); `retry.util.js:44-46` (`HttpTimeoutError` is transient), `http-client.js:128-134`. Measured: timeout 300 ms, upstream 1.5 s: 3 hits (HttpTimeoutError). |
| Retry on connection reset | Yes (when the error has a string `code`). | `retry.util.js:47-48`. Measured: socket destroyed: 3 hits, `HttpNetworkError` (`UND_ERR_SOCKET`). |
| Retry on POST / PATCH | No. Opt in per request with `retry: { methods: ['POST'] }`; the list replaces the default list. | `retry.util.js:58` (`GET, HEAD, OPTIONS, PUT, DELETE`); docs line 281 and 291. Measured: POST 503: 1 hit; PATCH 503: 1 hit; POST with `methods: ['POST']`: 3 hits. |
| Retry on 5xx / 429 | Yes for 408, 429, 500, 502, 503, 504; other statuses (404) are not retried. | `retry.util.js:59`, `http-client.js:147-149`. Measured: 503, 500, 429: 3 hits each; 404: 1 hit. Note the case in this report says "5xx only"; 501 and 505+ are not retried, 429 and 408 are (no check covers them). |
| `Retry-After` honored | Yes, seconds or HTTP-date; it replaces the backoff; a value above `maxDelay` (30 s default) means no wait and the 429/503 is thrown at once. | `utils/retry-after.util.js:15-30`, `retry.util.js:34-36`, `:108-110`. Measured: `Retry-After: 1`: gaps 1005 and 1005 ms; `Retry-After: 60` on 429: 1 hit, thrown after 3 ms; HTTP-date +1.5 s: first gap 1496 ms. |
| Throws on 4xx/5xx | Yes, `HttpResponseError` (`status`, `body`); `throwOnHttpError: false` returns the response instead. | `http-client.js:68`, `utils/response.util.js:50-53`. Measured: 404 throws, 1 hit; with `false`: `{status: 404, data: {e: 1}}`. Other errors: `HttpTimeoutError`, `HttpNetworkError`, `HttpParseError`. |

Non-default flags the 26 checks needed (checked with a harness subset of 9 checks, `results/http-client-nesthc-defaults-only.json` and `-timeout-only.json`; the breaker checks fail in both builds by construction because they have no breaker):
- `timeout: 2000` (default none). Defaults only: 3 of 9 pass; latency returns 200 after 3060 ms.
- `retry.attempts: 4` (default 3). With only `timeout`, still 3 of 9: latency, reset_peer and 5xx make 3 attempts, not 4.
- Backoff `delay: 100, maxDelay: 2000`: my choice to match the case, not needed to pass. Default backoff passed the same checks in the probes.
- `responseType: 'text'`: my choice so JSON validation stays in one path (default `'auto'` parses JSON by content-type and throws `HttpParseError` on bad JSON).
- A cockatiel breaker as an interceptor (below). Nothing else.

### Breaker, interceptors, logging, auth

- Breaker: the library has none. cockatiel plugs in as an interceptor: `(req, next) => breaker.execute(() => next(req))`. Interceptors run once per attempt (docs line 420; `http-client.js:114` builds the chain inside the attempt loop), so each attempt counts, and a thrown `HttpTimeoutError` or `HttpNetworkError` reaches the breaker. For 5xx, the interceptor sees the response before the status check (docs line 380), so the breaker used `orWhenResult(status >= 500)`. When the circuit is open the breaker throws `BrokenCircuitError`; the client does not treat it as a transient network error and does not retry it (the checks "fails fast 7 ms" and "hits 4, 5, 5" passed). The other way is the `fetch` option, like the ky variant (`http-client.js:194`).
- Auth headers: an interceptor sets the header on `request.headers`. Probe: a token counter gave `Bearer t1` on attempt 1 and `Bearer t2` on the retry, so each attempt gets a fresh token. Class interceptors (`@Injectable`, `HttpClientInterceptor.intercept`) get Nest DI (docs lines 382-418). Static headers go in `headers` of `register()`.
- Logging: an interceptor that logs `request.attempt` and the status (docs lines 422-445). `toHttpException()` also logs every failure it turns into a 5xx with context `HttpClient` (docs line 336-340). URL query values are masked in error messages (probe: `?email=***`).
- Error mapping to Nest: `toHttpException()` gave 502 for `HttpResponseError`, 504 for `HttpTimeoutError`, 502 for `HttpNetworkError` (probe). The spike did not use it; it keeps its own mapper so the 26 checks stay comparable.

### Testing story (probes in `probe-nesthc.ts`, run with real `@nestjs/testing`)

1. `Test.createTestingModule({ imports: [HttpClientModule.forRoot({ fetch: stub }), FeatureModule] })`: every client uses the stub and keeps its baseUrl, retry policy and interceptors. Probe: stub returns 503 then 200, service resolved `{n: 7}` and the stub was called 2 times. This is the docs' recommended way (docs lines 516-560).
2. `overrideProvider(getHttpClientToken())` replaces the client with a fake object. Probe: service resolved from the fake. (Docs line 571.)
3. `vi.stubGlobal('fetch', ...)` also works when no `fetch` option is set (docs line 560); not run.
No HTTP mock server such as nock or msw is needed for the first two. Not run with vitest; the probe is a plain Node script.

### Client code size

`http-nesthc.ts`: 32 non-blank, non-comment, non-import lines; 28 without the probe-mode switch (`collect-nesthc.py`). That is the module, the injectable service, the breaker interceptor, the error mapper and the Nest bootstrap, so it is not comparable line for line with 16 (fetch), 14 (ky), 30 (axios) and 20 (@nestjs/axios), which have no module or bootstrap. The config itself is one object of about 5 lines. Lines are not a quality measure.

### Install size

- Alone (`npm install --ignore-scripts --omit=peer`): 308 KB `node_modules`, 1 package. npm unpacked 102,902 B, 69 files. Runtime dependencies: none (package.json peers: `@nestjs/common`, `@nestjs/core`, `reflect-metadata`).
- With npm 11 auto-installed peers: 17,596 KB, 23 packages. In a Nest app the peers are already there, so the added cost is the 308 KB. Compare section 3.4 (ky 848 KB, axios + axios-retry 4,292 KB, @nestjs/axios 19,108 KB).

### Repo health and advisories (fetched 2026-12-20)

Health script, same method and window as section 4 (`--date 2026-12-19`; I added `nestjs/http-client` to `scripts/repo-health/repos.txt`; raw `spikes/repo-health/nesthc-health.json`):

| Repo | Issue first response (h) | PR first response (h) | Issue resolution (days) | PR closure ratio | Releases in window | Latest release | Absence factor | Scorecard |
|---|---|---|---|---|---|---|---|---|
| nestjs/http-client | 1.8 / 16.4 (n=6, none=2) | 11.4 / 11.9 (n=78, none=76) | 0.69 / 2.26 (n=5, all completed) | 1 (78/78) | 3 | 1.0.0, 2026-12-04 | 1 (91 commits, 6 authors) | not scanned |

- Host: `nestjs/http-client` (created 2026-09-23, MIT, 11 stars, default branch `master`, last push 2026-12-19, not archived). npm author Kamil Mysliwiec, who also maintains Nest.
- Commits (`gh api repos/nestjs/http-client/commits`, 91 total): renovate[bot] 70, kamilmysliwiec 15, ssilve1989 2, Fcmam5 2, ofri-peretz 1, mwawacek 1. The absence factor 1 counts the bot as top author (77%); among the 21 human commits, kamilmysliwiec has 15 (71%). The 76 PRs "without response" are renovate PRs, so the PR first-response number covers 2 human PRs.
- Issues: 1 open, the renovate "Dependency Dashboard". Closed human issues (#11, #12, #13, #15, #21) were filed 2026-10-06 to 10-09 and each has a fix PR (#14, #17, #18, #19, #24) within days: redirect origin bypass, retry option validation, 304 handling.
- Releases: 0.0.2 (2026-10-08), 0.0.3 (2026-11-06), 1.0.0 (2026-12-04). The package is 3 months old.
- Advisories: 0 in the repo advisories API, 0 in the global npm advisory DB (`affects=@nestjs/http-client`), 0 malware advisories. Same method as 3.5. A package this new has had little time to attract reports; zero is not strong evidence.
- Install scripts: `--ignore-scripts` was used for all installs here; I did not read the package's lifecycle scripts.

### Nest docs page

URL https://docs.nestjs.com/application/http-client (source `content/application/http-client.md`, fetched 2026-12-20). Quotes: "The `@nestjs/http-client` package provides a client for this, built on the `fetch` API that ships with Node.js." (intro). "The package has no dependencies besides `@nestjs/common` and `@nestjs/core`." (intro). "`0` means no timeout, which is the default." and "The timeout applies to **each attempt**, not to the whole call." (Timeouts and cancellation). "Retries are **on by default**. Without any configuration, a client makes up to 3 attempts for `GET`, `HEAD`, `OPTIONS`, `PUT`, and `DELETE`" and "`POST` and `PATCH` aren't retried" (Retries). "A `Retry-After` response header, in seconds or as an HTTP date, replaces the backoff." (Retries). "Interceptors ... run **once per attempt**, so a retry gets a fresh token" (Interceptors). "A stub `fetch` is the easiest way to test code that calls an external API." (Testing). "`@nestjs/axios` remains available." (intro hint).

### Data favors

- Does it pass the 26 checks: 25/26 on the first run, 26/26 apart from one stampede rep that is tied to Docker (0 of 12 on rerun). fetch and ky: 26/26 in the same session. No difference found in the 25 client-behavior checks.
- Defaults: data favors @nestjs/http-client over axios + axios-retry. It retries on timeout, reset, 5xx and 429 out of the box, honors `Retry-After`, has jitter, resets the timeout per attempt, and does not retry POST. axios needed 4 flags plus an archived plugin (3.6); this needs 2 (`timeout`, `attempts`) plus the breaker. Not better than ky on flags (ky needed 2, same count), and both lack a breaker.
- Risk: data favors waiting or pinning for repo maturity: 3 months old, 11 stars, 1.0.0 on 2026-12-04, maintained mostly by one person (the Nest maintainer), advisory history empty. ky and fetch + cockatiel have a longer record (repo-health.md).
- Fit with Nest: it is the only variant where DI, per-module named clients, `forRoot` defaults, class interceptors, `toHttpException` and a test stub option are built in.
- Testing: no mock server needed; two probes passed.

Limits: single run per check except stampede (3 + 12 reps); Redis timings are not a client property; Docker stampede 502s not isolated; the variant was run through `createApplicationContext` (no Fastify HTTP server) because the harness black-box runs the service behind its own `node:http` handler; decorators written as function calls; vitest not run; the Nest rendered docs page was not opened (markdown source only); streaming, redirects, `dispatcher` and HEAD/OPTIONS behavior not tested; the `retryIf` hook not tested; no speed or memory numbers; 429 and 408 retry (a default the case did not ask for) not covered by a check.
