# Sources: resilience (error handling, HTTP client, cache)

Fetch date for every entry: 2026-12-19 (raw files pulled with curl from the URL shown; quotes are exact text from the fetched file). Project: react-nestjs-boilerplate. Raw copies were kept in /tmp only; rerun the URL to check.

## 1. Go blog, "Working with Errors in Go 1.13"
- URL: https://go.dev/blog/go1.13-errors
- Section: "Examining errors with Is and As"; "Wrapping errors with %w"
- Quotes:
  - "The Go 1.13 errors package includes two new functions for examining errors: Is and As. The errors.Is function compares an error to a value."
  - "The As function tests whether an error is a specific type."
  - "In the simplest case, the errors.Is function behaves like a comparison to a sentinel error, and the errors.As function behaves like a type assertion."
  - "In Go 1.13, the fmt.Errorf function supports a new %w verb."
- Used for: the Go error style (sentinels, typed error, %w wrapping, errors.Is/As in toHTTP).

## 2. hashicorp/go-retryablehttp, README
- URL: https://raw.githubusercontent.com/hashicorp/go-retryablehttp/main/README.md
- Quote: "The `retryablehttp` package provides a familiar HTTP client interface with automatic retries and exponential backoff. It is a thin wrapper over the standard `net/http` client library and exposes nearly the same public API."
- Used for: what the library is. It names no circuit breaker; the README has no breaker text (grep for "circuit" found nothing).

## 3. hashicorp/go-retryablehttp, client.go (source)
- URL: https://raw.githubusercontent.com/hashicorp/go-retryablehttp/main/client.go
- Section: `baseRetryPolicy`, `DefaultBackoff`, `PassthroughErrorHandler`
- Quotes:
  - "// 429 Too Many Requests is recoverable. Sometimes the server puts a Retry-After response header to indicate when the server is available to start processing request from client."
  - "// Check the response code. We retry on 500-range responses to allow the server time to recover, as 500's are typically not permanent errors and may relate to outages on the server side. This will catch invalid response codes as well, like 0 and 999."
  - "// DefaultBackoff provides a default callback for Client.Backoff which will perform exponential backoff based on the attempt number and limited"
  - "// PassthroughErrorHandler is an ErrorHandler that directly passes through the values from the net/http library for the final request. The body is not closed."
- Used for: the default policy retries 429 and 5xx (the case says 5xx only, so CheckRetry was overridden); default backoff has no jitter (the spike supplies a jitter Backoff); PassthroughErrorHandler keeps the last status.

## 4. failsafe-go, README
- URL: https://raw.githubusercontent.com/failsafe-go/failsafe-go/main/README.md
- Quote: "Failsafe-go is a library for building resilient, fault tolerant Go applications. It works by wrapping functions with one or more resilience policies, which can be combined and composed as needed."
- Quote: "Failure handling: Retry, Fallback" / "Load limiting: Circuit Breaker, Adaptive Limiter, Adaptive Throttler, Bulkhead, Rate Limiter, Cache" / "Time limiting: Timeout, Hedge"
- Used for: failsafe-go ships retry, circuit breaker and timeout in one library.

## 5. failsafe-go v0.9.8, failsafehttp/policy.go (source, from the Go module cache)
- Path: github.com/failsafe-go/failsafe-go@v0.9.8/failsafehttp/policy.go
- Quotes:
  - "// NewRetryPolicyBuilder returns a retrypolicy.Builder that will retry non-terminal HTTP errors and responses up to 2 times, by default."
  - "// Retry on 429"
  - "// Retry on most 5xx responses"
- Used for: its default HTTP retry policy also retries 429, so the spike builds the policy from `retrypolicy.NewBuilder` instead.

## 6. cockatiel, readme
- URL: https://raw.githubusercontent.com/connor4312/cockatiel/master/readme.md
- Quotes:
  - "// Create a retry policy that'll try whatever function we execute 3\n// times with a randomized exponential backoff." (comment wraps over two lines in the example, section top of the readme)
  - "// Combine these! Create a policy that retries 3 times, calling through the circuit breaker"
  - "> Tip: exponential backoffs and circuit breakers are great friends!"
  - "The crowd favorite. By default, it uses a decorrelated jitter algorithm, which is a good default for most applications."
- Release status (npm registry, fetched 2026-12-19): latest `4.0.0`, published 2026-05-26T17:42:49Z; previous `3.2.1` on 2024-07-22. See also repo-health.md row for connor4312/cockatiel (0 GitHub releases, tags only).
- Used for: retry, breaker, backoff for the TS exceptions variant.

## 7. ky, readme
- URL: https://raw.githubusercontent.com/sindresorhus/ky/main/readme.md
- Section: `retry`
- Quotes:
  - "- `jitter`: `undefined`"
  - "- `retryOnTimeout`: `false`"
  - "Network errors (e.g., DNS failures, connection refused, offline) are automatically retried for retriable methods."
- Also from the installed package types (ky 2.3.0, `distribution/types/retry.d.ts`): "0.3 * (2 ** (attemptCount - 1)) * 1000" is the default delay formula.
- Used for: ky has retry, timeout and jitter built in but no circuit breaker; timeouts are not retried unless `retryOnTimeout: true`.

## 8. neverthrow, README
- URL: https://raw.githubusercontent.com/supermacro/neverthrow/master/README.md
- Section: "Recommended: Use `eslint-plugin-neverthrow`"
- Quotes:
  - "As part of `neverthrow`s bounty program, user mdbetancourt created `eslint-plugin-neverthrow` to ensure that errors are not gone unhandled."
  - "With `eslint-plugin-neverthrow`, you are forced to consume the result in one of the following three ways:" (`.match`, `.unwrapOr`, `._unsafeUnwrap`)
  - "This plugin is essentially a porting of Rust's `must-use` attribute."
- Release status: npm latest `8.2.0`, 2025-02-21; repo-health.md row for supermacro/neverthrow (0 tags in window, PR closure 0.06).
- Used for: the compiler does not flag a dropped Result; a lint rule does (not run here, see report).

## 9. Effect 4.2.1, package docs (`node_modules/effect/ai-docs`) and source
- Path: `effect@4.2.1/ai-docs/src/01_effect/04_errors/10_catch-tags.ts`, `effect/src/Cache.ts`, `effect/src/Effect.ts`
- Quotes:
  - "Use `Effect.catchTags` to handle several tagged errors in one place."
  - (Cache.ts) "A cache stores successful and failed lookup results, shares an in-progress lookup when multiple callers request the same missing key, and limits entries by capacity and optional time-to-live rules."
  - (Effect.ts, `timeout`) "Adds a time limit to an effect, triggering a timeout if the effect exceeds the duration."
- npm dist-tags (2026-12-19): latest 4.2.1, prev 3.22.6.
- Used for: Effect style, built-in retry, timeout and request sharing (single-flight). A grep of `effect/src` for "circuit" found no circuit breaker module.

## 10. golang.org/x/sync/singleflight
- URL: https://pkg.go.dev/golang.org/x/sync/singleflight
- Quotes:
  - "Package singleflight provides a duplicate function call suppression mechanism."
  - "Do executes and returns the results of the given function, making sure that only one execution is in-flight for a given key at a time. If a duplicate comes in, the duplicate caller waits for the original to complete and receives the same results."
- Used for: Go single-flight in the stampede test.

## 11. Toxiproxy, README
- URL: https://raw.githubusercontent.com/Shopify/toxiproxy/main/README.md
- Sections: "latency", "reset_peer"
- Quotes:
  - "Add a delay to data on a single proxy stream. The delay is equal to `latency` +/- `jitter`."
  - "Simulate TCP RESET (Connection reset by peer) on the connections by closing the stub Input immediately or after a `timeout`."
- Used for: the two toxics in the tests (latency 3000 ms downstream, reset_peer).

## 12. go-redis, README
- URL: https://raw.githubusercontent.com/redis/go-redis/master/README.md
- Quotes: "- Automatic connection pooling."; "Connection establishment can be retried by the connection pool when dialing fails."
- Used for: go-redis reconnects on the next command (R4 test).

## 13. rueidis, README
- URL: https://raw.githubusercontent.com/redis/rueidis/main/README.md
- Quote: "A fast Golang Redis client that does auto pipelining and supports server-assisted client-side caching."
- Used for: why rueidis differs from go-redis. The spike disables client-side caching (`DisableCache: true`) because a TTL cache-aside needs plain GET/SET.

## 14. ioredis, README
- URL: https://raw.githubusercontent.com/redis/ioredis/main/README.md
- Section: "Auto-reconnect"
- Quote: "`retryStrategy` is a function that will be called when the connection is lost."
- Used for: reconnect without process restart (R4).

## 15. node-redis, README
- URL: https://raw.githubusercontent.com/redis/node-redis/master/README.md
- Quote (events table): "Reconnection has stopped because `reconnectStrategy` returned `false` or an `Error`; emitted before the companion `error`"
- Used for: reconnect strategy for the node-redis adapter.

## 16. USGS GeoJSON feed documentation
- URL: https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php
- Quote (feed list): "Past Hour" / "Updated every minute."
- Fixture: https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson, fetched 2026-12-19T14:23:12Z, 3 features, saved at `spikes/resilience/fixture/all_hour.geojson`.
- Used for: the fake feed mirrors this shape (`type`, `metadata`, `features[].properties.mag/place/time`, `geometry.coordinates [lon, lat, depth]`, `id`).
