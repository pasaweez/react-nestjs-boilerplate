---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0021. Oxlint and Prettier for lint and format

## Context and Problem Statement

Lint must be fast and must not break Nest DI; format must be stable.

## Decision Drivers

* Speed and memory
* Nest DI safety
* Stable format

## Considered Options

* Oxlint (32 rules) + Prettier
* ESLint + Prettier
* Oxlint + Oxfmt
* `vp check`

## Decision Outcome

Chosen option: "Standalone Oxlint with a 32-rule config (type-aware via oxlint-tsgolint, `consistent-type-imports` off) and Prettier", because owner reason: "Oxlint for speed, Prettier for a stable format" (decisions.md).

### Consequences

* Good, because same 7 findings as ESLint; 6/6 seeded bugs (oxlint-turbo.md 4)
* Good, because cold 2.5 s vs 4.5 s, 165 MiB vs 1.1 GB
* Bad, because `consistent-type-imports` on broke the DI test 2 of 2 (oxlint-turbo.md 4)
* Bad, because tsgolint has absence factor 1

### Confirmation

CI runs `oxlint` and `prettier --check`.

## Pros and Cons of the Options

### Oxlint + Prettier

* Good, because fast and safe with the rule off

### Oxfmt

* Bad, because beta; 10 of 211 files differ from Prettier

## More Information

decisions.md. Evidence paths are relative to `docs/research/`.

2026-12-26, corrected against the code: `.oxlintrc.json` now has 35 rules on, not 32. The 2.5 s and 4.5 s are not lint times for this choice: they cover lint, format and `tsc` together, for Oxlint with Oxfmt against ESLint with Prettier. Lint alone took 0.70 s with Oxlint and 3.19 s with ESLint (oxlint-turbo.md).
