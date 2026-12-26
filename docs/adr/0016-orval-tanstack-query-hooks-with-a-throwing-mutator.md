---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0016. orval TanStack Query hooks with a throwing mutator

## Context and Problem Statement

The SPA needs typed hooks from the OpenAPI spec.

## Decision Drivers

* Type errors on wrong fields
* Maintenance
* Works with TanStack Query

## Considered Options

* orval 8.54.0
* openapi-typescript + openapi-fetch
* @hey-api/openapi-ts

## Decision Outcome

Chosen option: "orval with a throwing fetch mutator; the frontend imports the shared backend zod schemas", because owner reason (chat, 2026-12-20): accepted the recommendation; he has not used orval and wants to try it. Evidence: tsc caught 3/3 wrong cases and 4/4 runtime tests passed (decisions.md; orval-query.md).

### Consequences

* Good, because rename drift caught by tsc (orval-query.md 5)
* Bad, because the fetch client returns 4xx as data with `isError` false, so a mutator must throw (orval-query.md 3)
* Bad, because orval zod matched the backend on only 29/36 inputs, so it is not used for validation (orval-query.md 4)

### Confirmation

A web test asserts that a 401 makes the mutation's `isError` true.

## Pros and Cons of the Options

### orval

* Good, because 833 B client layer, PR closure ratio 1 (tooling.md)
* Bad, because 4xx not thrown by default

### openapi-typescript

* Bad, because maintenance mode, no security patches (tooling.md 5)

### hey-api

* Neutral, because its TanStack plugin was not tested

## More Information

decisions.md. Evidence paths are relative to `docs/research/`.

2026-12-26, corrected against the code: The web forms do not run a shared zod schema. `apps/web` imports only types and constants from `@repo/schemas`, and the API validates each request. The mutator throws an `ApiError` on every 4xx and 5xx answer, but no web test asserts that a 401 sets `isError`: `mutator.test.ts` covers only the error text.
