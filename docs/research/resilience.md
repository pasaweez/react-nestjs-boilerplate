# Resilience: error handling, HTTP client and cache (Quake Watch, USGS feed call)

Run date 2026-12-19. Spikes: `spikes/resilience/` (README has the rerun commands). Sources: `docs/research/sources/resilience.md`. Plan areas 3, 7, 8. Quality goals R1, R4, F2.

## 1. Question and candidates

Question: on one real case, how does each option handle the USGS feed call failing, so the owner can pick the error style, the HTTP client and the cache client?

Case, same for every option: `getRecentQuakes(minMag)` calls a fake USGS feed (real GeoJSON copy as fixture, fetched 2026-12-19) through Toxiproxy. 2 s timeout. 3 retries with exponential backoff + jitter on timeout, reset and 5xx only (never 4xx). Breaker opens after 5 failures for 30 s. Redis cache-aside, fresh 60 s, serve stale when upstream fails. No cache and failure: typed error mapped to 503 `UPSTREAM_TIMEOUT` or 502 `UPSTREAM_ERROR`. Bad JSON or bad shape: 502 `UPSTREAM_BAD_DATA`.

Variants built (9), versions as installed on the run day:

| Variant | Error style | HTTP / retry / breaker | Cache |
|---|---|---|---|
| go-rh-goredis | `errors.Is/As`, `%w`, 4 sentinels + 1 typed error | net/http + go-retryablehttp v0.7.8 + hand-written breaker | go-redis v9.24.1 |
| go-rh-rueidis | same | same | rueidis v1.0.81 |
| go-fs-goredis | same | net/http + failsafe-go v0.9.8 (retry, breaker, timeout) | go-redis |
| go-fs-rueidis | same | same | rueidis |
| ts-exc-fetch-ioredis | exceptions + one `toHttp` | fetch + `AbortSignal.timeout` + cockatiel 4.0.0 | ioredis 6.2.0 |
| ts-exc-ky-ioredis | exceptions + one `toHttp` | ky 2.3.0 built-in retry/timeout + cockatiel breaker | ioredis |
| ts-exc-fetch-noderedis | exceptions + one `toHttp` | fetch + cockatiel | node-redis 6.4.0 |
| ts-neverthrow | neverthrow 8.2.0 `Result` | fetch, hand-written retry and breaker | ioredis |
| ts-effect | Effect 4.2.1 | fetch, Effect retry/timeout, hand-written breaker | ioredis |

Go 1.27.5, golang.org/x/sync v0.25.0 (singleflight), Node 24.20.0, TypeScript 7.1.2, redis:8, ghcr.io/shopify/toxiproxy:latest. Single-flight in TS is a promise map in every variant (Effect also has `Cache`, see 3.6).

## 2. Method

- Fake feed (Node, :56201) with modes ok, 503, 404, bad JSON, bad shape, and a delay. Toxiproxy (container `res-toxiproxy`, :56211) in front of it. Redis container `res-redis` (:56220). Each variant runs as a real HTTP server; one black-box runner (`harness/run-scenarios.mjs`) drives all 9 with the same checks.
- Scenarios per variant (26 checks, 25 for rueidis variants because of the boot check): happy path (miss then hit, filter), latency toxic 3000 ms, `reset_peer` toxic, 5xx (4 upstream calls), 4xx (1 call, no retry), bad JSON and bad shape (1 call each), stale served on 5xx and on timeout, breaker (opens after 5 failures: calls 4, 5, 5; fails fast; stays open under a 30 s window; half-open probe closes it with a 2 s window), Redis stopped (container stop) with and without upstream, Redis started again (R4), process started while Redis is down, 100 concurrent cold misses with single-flight off and on (3 repetitions each).
- Compile checks: `compile-check/run.sh` leaves one error path unhandled in a scratch copy and records the output (`results/compile-check.txt`).
- Results: `spikes/resilience/results/scenarios-final-2026-12-19.json`. Rerun: see the spike README.
- Not done: no speed benchmark (owner cut it), no tinybench GET/SET micro-measure (not cheap enough to add; nothing here measures Redis client speed). Added overhead per call was not measured.

## 3. Results

### 3.1 Tests per toxic (final run, 232 checks)

230 of 232 passed. All 9 variants pass every toxic: latency 3 s, `reset_peer`, 5xx, 4xx, bad JSON, bad shape, stale, breaker, Redis down, Redis restart. The 2 failures are the same check in both rueidis-based Go variants: the process cannot start while Redis is down (see 3.5). Earlier partial runs also showed stampede flakes, see 3.6.

Time for the latency toxic (4 attempts x 2 s + backoff), per variant: 8098 to 8945 ms. The spec (2 s timeout x 4 attempts) means a caller waits about 8 s before getting 503. That comes from the case, not from a library. Decision for the owner: put a total deadline on the whole call, or fewer retries on the request path.

### 3.2 Lines and error paths

Lines are non-blank, non-comment lines, counted by script. They are not a clean like-for-like: Go splits the case across shared files, TS variant files each hold their own cache-aside and use `common.ts` (66 lines: config, GeoJSON validation, 2 cache adapters, a 12-line breaker, instrumentation).

| Variant | Lines of the case | What is hand-written |
|---|---|---|
| Go core shared by all Go variants | errors.go 22 + quake.go 49 (parse/validate) + service.go 83 (cache-aside, stale, singleflight) + `toHTTP` 13 = 167 | |
| + go-retryablehttp | + fetch 82 | own breaker (about 42 lines), jitter backoff, retry predicate |
| + failsafe-go | + fetch 32 | nothing |
| + go-redis / rueidis | + 28 / + 34 | |
| TS exceptions (fetch + cockatiel + ky both inside) | exceptions.ts 73 | nothing for the cockatiel path; ky path adds its own client config and a cockatiel breaker |
| TS neverthrow | neverthrow.ts 55 | retry (3 lines), breaker (shared 12), backoff |
| TS Effect | effect.ts 56 | breaker (shared 12) |

Go totals with go-redis: 277 (retryablehttp) and 227 (failsafe-go). TS totals add `common.ts`: 139 / 121 / 122 including the unused second cache adapter and instrumentation.

Error paths visible in the signature or type (checked by making `tsc` print the types; Go read from source):

| Style | Signature of the use-case function | Failure kinds visible in it |
|---|---|---|
| Go | `(quakes, source, error)` | 1 error slot, 0 of 5 kinds. The kinds are 4 exported sentinels + `*StatusError` in errors.go. |
| TS exceptions | `Promise<{ quakes; source }>` | 0. Not even that it can fail. |
| neverthrow | `Promise<Result<{...}, UpstreamErr>>` | 5 (`timeout`, `network`, `status`, `bad_data`, `circuit_open`) |
| Effect | `Effect<{...}, UpstreamErr, never>` | 5 tagged classes |

### 3.3 Does the compiler flag an unhandled error path (exact output)

| Check | Result |
|---|---|
| Go G1: new sentinel, `toHTTP` not updated | `go build` OK, `go vet` OK. No message. Behavior: falls to the `default` branch, returns 500 `INTERNAL`. |
| Go G2: `qs, src, _ := ...` drops the error | `go build` exit 0, `go vet` exit 0. No message. |
| Go G3: bare call `svc.GetRecentQuakes(...)` | exit 0 for both. No message. |
| Go G4: `err` declared, never read | `./main.go:90:12: declared and not used: err` (only this case is flagged) |
| TS exceptions T1: new `UpstreamRateLimited`, `toHttp` not updated | `tsc` exit 0. No message. |
| TS exceptions T2: remove the try/catch in `handle` | Only `TS6133: 'toHttp' is declared but its value is never read.` (side effect of `noUnusedLocals`). Nothing about the uncaught throw. |
| neverthrow T3: read `r.value` without checking | `TS2339: Property 'value' does not exist on type 'Result<{ quakes: Quake[]; source: string; }, UpstreamErr>'. Property 'value' does not exist on type 'Err<...>'.` |
| neverthrow T4: new `kind: 'rate_limited'`, `toHttp` not updated | `TS2345: Argument of type '{ kind: "rate_limited"; }' is not assignable to parameter of type 'never'.` This works because the switch ends in `assertNever(e)`, which I wrote. Without that line there is no message. |
| neverthrow T5: floating `getRecentQuakes(1);` | `tsc` exit 0. No message. The README names `eslint-plugin-neverthrow` for this; not run here. |
| Effect T6: new `RateLimited` in `UpstreamErr`, `catchTags` not updated | `TS2322: Type 'Effect<Reply, RateLimited, never>' is not assignable to type 'Effect<Reply, never, never>'. Type 'RateLimited' is not assignable to type 'never'.` |
| Effect T7: delete the `CircuitOpen` handler | `TS2322: Type 'Effect<Reply, CircuitOpen, never>' is not assignable to type 'Effect<Reply, never, never>'.` |
| Effect T8: skip `catchTags`, no type annotation, `runPromise` | `tsc` exit 0. No message. The flag in T6/T7 exists only because `handled` is annotated `Effect<Reply, never>`. |

I did not run `errcheck` or `golangci-lint` for Go, so whether a linter flags G2 and G3 is unverified.

### 3.4 Retry and breaker behavior by library (observed while building)

- go-retryablehttp: default `CheckRetry` retries 429 and 5xx, so the case's "5xx, never 4xx" needed a custom `CheckRetry`. Default backoff has no jitter (spike writes its own). Default error handler hides the last status behind a "giving up" error, so the spike sets `PassthroughErrorHandler`. It has no breaker: the spike's breaker is a 42-line `RoundTripper`.
- failsafe-go: retry, breaker and timeout compose in one `RoundTripper`. First run of the breaker check failed: with the circuit open, the retry policy kept retrying `ErrOpen` and the call took 783 to 895 ms instead of failing fast. Fixed with `AbortOnErrors(circuitbreaker.ErrOpen)`; after that 5 ms to 105 ms. Its HTTP default policy also retries 429, so the spike builds from `retrypolicy.NewBuilder`.
- cockatiel: `maxAttempts: 3` means 3 retries (4 calls), matching the README comment "retry three times". Default backoff is decorrelated jitter. `wrap(retry, breaker)` gave the exact call counts of the case.
- ky: `retryOnTimeout` defaults to false and `jitter` to undefined, so both are set explicitly. No breaker; the spike puts a cockatiel breaker inside ky's `fetch` option so each attempt is counted. Passes all checks.
- neverthrow: no retry or timeout helpers; retry is 3 lines of `orElse`, breaker is the shared class.
- Effect: `Effect.retry({ while, times, schedule })` with `Schedule.exponential(100).pipe(Schedule.jittered)`, and `Effect.tryPromise` with an `AbortSignal`. No breaker in the library (grep of `effect/src` found none).

### 3.5 Redis down and restart (R4)

All 9 variants kept serving through the upstream path while Redis was stopped, and used the cache again after `docker start` with no process restart. Times are from one run each (no repetition; treat as indicative).

| Cache client | Request time while Redis is stopped (2 requests) | Cache working again after Redis start | Process start with Redis down |
|---|---|---|---|
| go-redis | 1248 and 1249 ms (go-rh), 1321 and 1296 ms (go-fs) | 19 and 155 ms | boots and serves; connects 200 ms (go-rh), 16 ms (go-fs) after Redis appears |
| rueidis | 403 and 502 ms (go-rh), 501 and 491 ms (go-fs) | 141 and 34 ms | exits: `rueidis: dial tcp 127.0.0.1:56220: connect: connection refused` (NewClient returns an error; the spike did not add a retry loop) |
| ioredis (`enableOfflineQueue: false`) | 43/16 (exceptions+fetch), 29/15 (ky), 107/37 (neverthrow), 21/16 (Effect) ms | 7 to 316 ms (neverthrow 7, others 313 to 316) | boots, connects 44 to 379 ms after Redis appears (neverthrow 156, Effect 379) |
| node-redis (`disableOfflineQueue: true`) | 17 and 25 ms | 349 ms | boots and connects 388 ms after Redis appears |

Why the Go numbers differ: each cache call (get, recheck get, set) waits up to the 300 ms dial timeout I set, so a request does about 3 waits. The TS clients fail at once because their offline queue is off. These are my settings, not library limits; a breaker around the cache would remove the Go wait (not built).

### 3.6 Cache stampede: 100 concurrent cold misses, upstream calls

Single-flight on: 1 upstream call in 27 of 27 runs (9 variants x 3 runs), all 100 callers got 200. This is the final run, after a warm-up burst of 100 parallel requests through Toxiproxy was added to the harness. Before it, go-rh-goredis made 8 and 10 upstream calls with single-flight on. Reason: singleflight merges only callers that overlap in time; if the leader's call fails (here a stalled connection counted as a timeout), callers arriving afterwards find no cache and start a new flight. One call holds when the leader succeeds. Go uses `singleflight.Group.Do` with a cache re-check inside; TS uses a promise map. I did not measure Effect's `Cache` as single-flight separately: the Effect variant uses it (`Cache.make` with TTL 0) and also gave 1 call in 3 of 3 runs.

Single-flight off: upstream calls per run (3 runs each):

| Variant | Calls per run |
|---|---|
| go-rh-goredis | 99, 101, 81 |
| go-rh-rueidis | 100, 100, 100 |
| go-fs-goredis | 100, 100, 37 |
| go-fs-rueidis | 72, 100, 100 |
| ts-exc-fetch-ioredis | 78, 79, 100 |
| ts-exc-ky-ioredis | 97, 47, 57 |
| ts-exc-fetch-noderedis | 100, 38, 100 |
| ts-neverthrow | 59, 100, 100 |
| ts-effect | 100, 100, 100 |

Counts below 100 have two causes. In TS, requests that arrive after the first response already wrote the cache read it. In 6 of the 27 runs some callers got 502 `UPSTREAM_ERROR` with `upstream circuit open`: a few of the 100 simultaneous connections took more than 2 s, those timeouts counted as breaker failures, and the breaker opened and rejected the rest. So without single-flight, a stampede can open the breaker and turn a cache miss into user-visible 502s. The stalled connections were seen only with the 100-connection burst; the cause is not isolated. I infer the Docker Desktop port forward on macOS (a warm-up burst through Toxiproxy before each run reduced but did not remove it). One extra finding while building: a first Go version without the cache re-check inside the flight sometimes made 8 to 20 upstream calls with single-flight on; the same flakes appeared when the first call stalled, so I cannot say how much the re-check alone mattered.

### 3.7 F2: replace one library behind an interface (counted from the spike layout, not a live swap)

| Swap | Files touched | Note |
|---|---|---|
| Go cache: go-redis to rueidis | `cache_*.go` (1 file, 28 to 34 lines) + constructor branch in `main.go` | `newRueidisCache` returns `(Cache, error)`, `newGoRedisCache` returns `Cache`, so the call site in `main.go` changes shape. Same cause as the boot failure in 3.5. |
| Go HTTP: retryablehttp to failsafe-go | `fetch_*.go` (1 file, 32 to 82 lines) + switch in `main.go` | `Fetch` is `func(ctx) ([]byte, error)`; `service.go` does not change. |
| TS cache: ioredis to node-redis | 1 function in `common.ts` | Both implement `Cache { get, set }`. |
| TS HTTP: fetch + cockatiel to ky | inside `exceptions.ts` only (2 functions) | The neverthrow and Effect variants have their own fetch code and would each need a separate edit. |
| Error style | the whole use-case file and the handler | Not swappable behind an interface. |

## 4. Repo health (from `docs/research/repo-health.md`, not remeasured)

| Library | Latest release | Releases in window | Issue first response (median / p90, h) | PR closure | OpenSSF |
|---|---|---|---|---|---|
| hashicorp/go-retryablehttp | none (latest tag commit 2025-06-18) | 0 (tags) | 1 issue, no response | 0.32 (10/31) | 5.7 |
| failsafe-go/failsafe-go | 2026-09-30 | 5 | 1012.1 / 1204.5 (n=8) | 0.6 (12/20) | 3.8 |
| connor4312/cockatiel | 2020-09-25 on GitHub, tag commit 2024-07-22; npm 4.0.0 on 2026-05-26 | 0 (tags) | 105.6 / 171 (n=6) | 1.48 (31/21) | 4.5 |
| sindresorhus/ky | 2026-12-09 | 9 | 3.6 / 12.3 (n=28) | 1.16 | not scanned |
| supermacro/neverthrow | tag 2025-02-21 | 0 (tags) | 375.7 / 656.1 (n=16) | 0.06 (1/16) | 4.2 |
| Effect-TS/effect | 2026-12-06 | 1460 | 7.2 / 40.7 (n=100+) | 0.93 | not scanned |
| redis/go-redis | 2026-11-27 | 14 | 20.9 / 164.3 | 0.93 | 7.6 |
| redis/rueidis | 2026-12-17 | 12 | 14 / 123.4 | 0.73 | 5.4 |
| redis/ioredis | 2026-12-14 | 15 | 4.9 / 27.5 | 0.97 | not scanned |
| redis/node-redis | 2026-11-23 | 10 | 15.5 / 52.7 | 0.99 | 6.7 |

Release status notes: go-retryablehttp last tag commit is 2025-06-18 (v0.7.8 is the newest on the Go proxy) and its open issues are 51. cockatiel 4.0.0 was published to npm on 2026-05-26 although GitHub shows no release; the repo-health row shows 44 commits by 10 authors in the window, but its latest GitHub tag commit is 2024-07-22 and npm 4.0.0 (2026-05-26) has no matching GitHub release. neverthrow's last npm version is 8.2.0 from 2025-02-21 and 1 of 16 PRs closed. failsafe-go has 1 contributor above 50% commits (absence factor 1).

## 5. Data favors

- Error style, compile-time flagging of a forgotten failure kind: data favors neverthrow or Effect over Go errors and TS exceptions. In my checks only those two refused to compile when a new error kind was left unmapped (T4, T6, T7); Go G1/G2/G3 and TS T1/T2 compiled silently. Caveat: neverthrow's flag needed my own `assertNever`, and Effect's needed a type annotation on the handler.
- Between neverthrow and Effect: no difference in tests (26/26 each) or case size (55 vs 56 lines). Effect gave retry, timeout and request-sharing without hand-written code (neverthrow needed hand-written retry). neverthrow health is weak (0.06 PR closure, last version 2025-02) and Effect health is strong (1460 releases in window, first response 7.2 h). Data favors Effect on build effort and health; the extra concept load of Effect was not measured.
- Go error handling: data favors nothing over TS exceptions on compile-time safety (same silent outcome); it differs in that the signature always shows an error slot and `go vet` plus the compiler catch an unused `err` (G4).
- HTTP client, Go: data favors failsafe-go on effort (32 vs 82 lines, breaker built in, 26/26) and retryablehttp on nothing measured here. Against failsafe-go: first response 1012 h and absence factor 1; go-retryablehttp is no healthier (0 tags, PR closure 0.32), so health does not separate them.
- HTTP client, TS: no difference found between fetch + cockatiel and ky + cockatiel in the 26 checks. cockatiel did retry + breaker in 1 call; ky has built-in retry but still needed a breaker library and 2 non-default flags.
- Cache client: no difference found in correctness (all 9 pass stale/stampede/restart). Differences observed: rueidis exits when Redis is down at start; go-redis spent about 1.3 s per request while Redis was down with my 300 ms dial timeout; ioredis and node-redis failed fast with the offline queue off.
- Stampede: data favors single-flight on, in every variant: 1 upstream call vs 37 to 101, and without it some callers got 502 in 6 of 27 runs (breaker opened).

## 6. Open questions and limits

- One run per variant for the Redis timings; stampede 3 runs. Stampede spread is wide; the 502s under 100 connections are tied to this Docker-on-macOS setup and are unverified outside it.
- Breaker policies: failsafe-go `WithFailureThreshold` is documented as "the number of consecutive failures that must occur when in a ClosedState in order to open the circuit"; cockatiel `ConsecutiveBreaker` and my hand-written one are also consecutive. So all three are the same kind. Other breaker types (ratio, rate) were not tested.
- Breaker half-open is tested with a 2 s window, not 30 s.
- Go G2/G3 under `errcheck`/`golangci-lint`, neverthrow T5 under its ESLint plugin: not run.
- Effect `Cache` was used for single-flight with TTL 0; I did not check what it does on a failed lookup beyond the 27/27 passes.
- No speed numbers. The Redis client micro-benchmark was not run.
- The 8 s worst-case latency (4 x 2 s timeout) is a property of the case; owner decision.
- Retry-After on 429/503 was not part of the case and not tested.

## Reviewer notes (main session, 2026-12-20)

- `compile-check/run.sh` rerun: output identical to the committed `results/compile-check.txt`.
- errcheck (github.com/kisielk/errcheck@latest, run on a temp copy of `go/`):
  - G2 (`qs, src, _ := ...`): not reported by default; reported with `-blank` (`main.go:90:12`).
  - G3 (call as a bare statement): reported by default and with `-blank` (`main.go:90:22`).
  - G1 (new error kind not mapped in `toHTTP`) is not an unchecked error, so errcheck cannot see it. Go has no compiler or linter check that a set of error kinds is fully mapped, unless the kinds are modeled as an enum-like type and checked with a linter such as `exhaustive` (not tested).
- Reading: with `errcheck -blank` in CI, Go catches dropped errors (G2, G3). Only Effect and neverthrow catch an unmapped new error kind (G1 equivalent: T4, T6, T7).
