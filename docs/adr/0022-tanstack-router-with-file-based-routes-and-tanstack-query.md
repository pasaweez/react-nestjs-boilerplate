---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0022. TanStack Router with file-based routes and TanStack Query

## Context and Problem Statement

The SPA needs a router; the owner likes file-based routing.

## Decision Drivers

* Type-safe links and search params
* File routes as the main path
* Auth guard without wasted calls

## Considered Options

* TanStack Router 1.171.0
* React Router 8.5.5 framework mode

## Decision Outcome

Chosen option: "TanStack Router with file-based routes, plus TanStack Query", because owner reason: he already uses TanStack Query (decisions.md, Frontend).

### Consequences

* Good, because tsc failed on 7 of 7 wrong cases; React Router let 4 through (decisions.md)
* Good, because `beforeLoad` guard: 0 API calls before redirect vs 2 (router.md 5)
* Bad, because 375 open issues vs 82 (decisions.md)
* Bad, because largest chunk 123.0 vs 67.7 kB gzip (router.md 5)

### Confirmation

A tsc test file with wrong links fails to compile.

## Pros and Cons of the Options

### TanStack Router

* Good, because type safety and recommended file routes

### React Router

* Good, because faster HMR
* Bad, because 4 unsafe cases compiled

## More Information

router.md. Evidence paths are relative to `docs/research/`.

2026-12-26, corrected against the code: The "7 of 7" is wrong. In router.md, TanStack Router failed `tsc` on 5 of 5 wrong search and route cases, and React Router gave no error in 4 of 6. The repo has no test file with wrong links: `pnpm typecheck` checks the links that the app uses.
