---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0020. Vitest as the test runner

## Context and Problem Statement

Unit and integration tests for Nest and React.

## Decision Drivers

* Speed
* ESM without flags
* Nest DI works

## Considered Options

* Vitest
* Jest

## Decision Outcome

Chosen option: "Vitest", because owner reason: he already uses pnpm + Turborepo + Vitest (decisions.md).

### Consequences

* Good, because 2.2 s vs Jest 3.2 s, no ESM flags (tooling.md 5)
* Good, because Nest DI works under Vitest 5 with no SWC (vite-plus.md 3.2)
* Bad, because the trial needed explicit `@Inject(Token)` (trials.md 5); kept as a rule

### Confirmation

`pnpm turbo run test` passes on a clean clone.

## Pros and Cons of the Options

### Vitest

* Good, because faster and fewer config lines (13 vs 18)

### Jest

* Bad, because experimental Node flag for ESM

## More Information

decisions.md. Evidence paths are relative to `docs/research/`.
