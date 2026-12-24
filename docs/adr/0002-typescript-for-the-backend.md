---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0002. TypeScript for the backend

## Context and Problem Statement

The backend could be TypeScript or Go. The owner wants one ORM for SQLite and MongoDB across the system.

## Decision Drivers

* One data library for SQLite and MongoDB
* Onboarding
* Type safety

## Considered Options

* TypeScript
* Go

## Decision Outcome

Chosen option: "TypeScript", because owner reason: the one-ORM rule; Go has no library covering SQLite and MongoDB fully (decisions.md, Backend).

### Consequences

* Good, because Prisma, MikroORM and others cover both databases (data-layer-onelib.md 5)
* Good, because one language with the React app
* Bad, because Go used 4 to 10 times less memory and started 10 to 35 times faster (framework.md, data-layer.md)

### Confirmation

All apps build and test under one `pnpm turbo run build test`.

## Pros and Cons of the Options

### TypeScript

* Good, because one ORM covers both databases
* Bad, because higher memory and slower cold start

### Go

* Good, because 29 to 34 MB RSS against 117 to 292 MB (data-layer.md 5)
* Bad, because upper/db has no Mongo transactions, no migrations, no relation loading (data-layer-onelib.md)

## More Information

decisions.md, Backend, 2026-12-20. Evidence paths are relative to `docs/research/`.
