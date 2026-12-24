---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0017. @nestjs/http-client with a cockatiel breaker and a single-flight cache

## Context and Problem Statement

Calls to external APIs need timeout, retry, breaker and cache.

## Decision Drivers

* Correct defaults
* Nest DI and testing
* Security record

## Considered Options

* @nestjs/http-client
* fetch + cockatiel
* ky + cockatiel
* axios + axios-retry
* @nestjs/axios

## Decision Outcome

Chosen option: "@nestjs/http-client 1.0.0 with `timeout` and `retry.attempts` set, a cockatiel breaker as an interceptor, and a single-flight Redis cache", because owner reason: it is the official NestJS pick (decisions.md).

### Consequences

* Good, because retries 408, 429, 5xx on safe methods and honors Retry-After (http-client.md Defaults)
* Good, because 0 advisories, 308 KB, no runtime deps
* Good, because single-flight: 1 upstream call for 100 callers in 27 of 27 runs (resilience.md 3.6)
* Bad, because package is 3 months old, 11 stars (decisions.md)
* Bad, because no timeout by default; 3 attempts by default (http-client.md Defaults)

### Confirmation

Resilience checks (timeout, reset, 5xx, breaker, stampede) run against a fake upstream in CI.

## Pros and Cons of the Options

### @nestjs/http-client

* Good, because DI, test stub and Retry-After built in
* Bad, because young

### axios

* Bad, because axios-retry archived and 83 advisories (http-client.md 3.5)

### fetch / ky + cockatiel

* Good, because 26/26
* Neutral, because no Nest integration

## More Information

The single-flight part comes from resilience.md 5, not from a separate decisions.md entry. Evidence paths are relative to `docs/research/`.

2026-12-20: the client factory moved from `packages/weather` to `packages/nest-common` (ADR-0040); the decision is unchanged.

2026-12-24, amended by the owner: built for one api process. The cache is in memory, there is no cockatiel breaker and no shared client factory. A failed load blocks new calls for 30 s, which covers what the breaker was for. For two or more api processes, or many calls to one upstream, go back to the Redis cache and the breaker above. Code: `apps/api/src/examples/holidays/holidays.service.ts`.
