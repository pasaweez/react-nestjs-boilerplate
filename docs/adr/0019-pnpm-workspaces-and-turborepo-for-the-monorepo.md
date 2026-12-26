---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0019. pnpm workspaces and Turborepo for the monorepo

## Context and Problem Statement

web, api, events, mcp and shared packages live in one repo.

## Decision Drivers

* Cached reruns
* Affected-only CI
* Pruned Docker builds

## Considered Options

* Turborepo
* Nx
* moon
* Vite+ (`vp run`)

## Decision Outcome

Chosen option: "pnpm workspaces + Turborepo", because owner reason: he already uses pnpm + Turborepo + Vitest (decisions.md).

### Consequences

* Good, because cached rerun 0.94 s vs Nx 2.37 s, moon 1.48 s (tooling.md 5)
* Good, because `turbo prune --docker`: web-only change rebuilt the api image in 6.8 s vs 62.6 s for Nx (tooling.md 3.5)
* Bad, because `tsconfig.base.json` is not copied by prune; needs a COPY line (tooling.md 3.5)

### Confirmation

CI runs `turbo run build test --affected` on pull requests.

## Pros and Cons of the Options

### Turborepo

* Good, because fastest cached rerun
* Bad, because Go needs a package.json shim

### Vite+

* Bad, because no `--affected`, no Docker prune, re-ran 3 to 4 of 17 tasks on an unchanged run (vite-plus.md)

## More Information

decisions.md, monorepo. Evidence paths are relative to `docs/research/`.

2026-12-20: `alerts` renamed `events` (ADR-0040, impact file C1).

2026-12-26, corrected against the code: CI runs every task on every pull request, without `--affected`. The `Dockerfile` does not use `turbo prune`: it installs again with `pnpm install --prod --filter`. So the prune times and the `tsconfig.base.json` point above do not apply to this repo. The reason for the choice stays the same.
