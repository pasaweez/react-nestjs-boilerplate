---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0029. One Prisma major per workspace package

## Context and Problem Statement

api uses Prisma 7 and events uses Prisma 6. One app loading both needed a runtime copy step (better-auth.md 3.12).

## Decision Drivers

* No copy step
* Each image works on its own

## Considered Options

* One major per package, no process loads both
* One package with both majors and `postbuild.sh`

## Decision Outcome

Chosen option: "One major per package", because pnpm installs dependencies per package, so each generated client resolves its own `@prisma/client`. Design call, not measured.

### Consequences

* Good, because avoids a 9-line copy script per build
* Bad, because not built in any spike; resolution through hoisting is unverified

### Confirmation

CI: each image imports its client and runs one query; `pnpm why @prisma/client` shows one major per app. Fallback: the measured copy step.

## Pros and Cons of the Options

### Per package

* Good, because simpler builds
* Bad, because untested

### Copy step

* Good, because measured
* Bad, because a build hack

## More Information

DESIGN.md section 8. Evidence paths are relative to `docs/research/`.

2026-12-20: `alerts` renamed `events` (ADR-0040, impact file C1).
