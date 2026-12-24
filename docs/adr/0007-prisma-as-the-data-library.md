---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0007. Prisma as the data library

## Context and Problem Statement

One ORM for the whole system: upkeep, onboarding and type safety.

## Decision Drivers

* Type safety
* Onboarding
* Company-backed
* SQLite and MongoDB support

## Considered Options

* Prisma
* MikroORM
* TypeORM
* Deepkit
* Hand-written repositories (Kysely + mongodb driver)

## Decision Outcome

Chosen option: "Prisma", because owner reasons: type safety, onboarding, company-backed (decisions.md, Data layer).

### Consequences

* Good, because faster than MikroORM on SQLite: getById 204 vs 321 µs, list-200 816 vs 1,489 µs (decisions.md)
* Good, because wrong field name fails to compile (data-layer.md 3.3)
* Bad, because slowest on Mongo: Prisma 6 getById 2,278 µs vs MikroORM 1,776 µs (decisions.md)
* Bad, because 49 hand lines to add an entity on 3 DBs, the most (data-layer.md 3.3)
* Bad, because no Prisma Migrate on Mongo, only `db push` (data-layer-onelib.md 3.7)

### Confirmation

Each service's contract tests pass on its database in CI.

## Pros and Cons of the Options

### Prisma

* Good, because typed and company-backed
* Bad, because slowest on Mongo

### MikroORM

* Good, because one repository file for all DBs (data-layer.md 5)
* Bad, because one person made 73% of commits in 12 months

### TypeORM

* Bad, because Mongo rollback failed and relation loading failed

### Deepkit

* Bad, because reflection empty on TypeScript 7.1.2

### Kysely + driver

* Good, because fastest (88 µs getById SQLite)
* Bad, because Mongo filter field names unchecked (repository-pattern.md)

## More Information

decisions.md, Data layer; repository-pattern.md. Evidence paths are relative to `docs/research/`.
