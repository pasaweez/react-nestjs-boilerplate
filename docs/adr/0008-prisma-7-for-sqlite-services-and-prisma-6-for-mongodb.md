---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0008. Prisma 7 for SQLite services and Prisma 6 for MongoDB services

## Context and Problem Statement

Prisma 7 has no MongoDB support. Prisma 6 supports MongoDB but is slower on SQLite.

## Decision Drivers

* Speed on SQLite
* MongoDB support
* Path to Prisma 8

## Considered Options

* Prisma 7 (SQLite) + Prisma 6 (Mongo)
* Prisma 6 for both
* Prisma 8 rc for both

## Decision Outcome

Chosen option: "Prisma 7 for SQLite and Prisma 6 for MongoDB, moving to Prisma 8 when stable", because owner reason (chat, 2026-12-20): the boilerplate shows both versions in 2 services so the team can see the setup difference; move all to Prisma 8 when it is stable. Evidence: Prisma 6 on SQLite was 1.5 to 3.2 times slower than Prisma 7 and Prisma 7 has no MongoDB (decisions.md, Data layer).

### Consequences

* Good, because query code is identical between 6 and 7; only setup differs (decisions.md)
* Good, because Better Auth core 37/37 on both (better-auth.md 3.1)
* Bad, because two CLIs and two client majors in one repo; one app loading both needed a copy step (better-auth.md 3.12)
* Bad, because MongoDB must be a replica set: standalone failed every write with P2031 (outbox-mongo.md 3.2)

### Confirmation

CI builds each image and runs one query per Prisma client (see ADR-0029).

## Pros and Cons of the Options

### 7 + 6

* Good, because fastest supported option per DB
* Bad, because two majors

### 6 for both

* Good, because one CLI
* Bad, because 1.5 to 3.2 times slower on SQLite and still two schema files (data-layer-onelib.md 3.7)

### 8 rc

* Bad, because no Mongo transaction API and 110 breaking-change entries rc.21 to rc.29 (prisma8.md)

## More Information

prisma8.md supports the decision (decisions.md, Evidence added after the pick). Evidence paths are relative to `docs/research/`.
