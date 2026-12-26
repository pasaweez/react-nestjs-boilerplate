---
status: superseded by ADR-0041
date: 2026-12-20
decision-makers: the owner
---

# 0025. Service split: api on SQLite, alerts on MongoDB

**Superseded by [ADR-0041](0041-service-roles-api-on-sqlite-events-on-mongodb.md).**

## Context and Problem Statement

The owner wants 2 services in the boilerplate, one per database (decisions.md, Data layer). The weather demo needs a role for each.

## Decision Drivers

* Show SQLite and MongoDB
* No container opens another's database
* Put the outbox on a tested path

## Considered Options

* api (SQLite: auth, places, inbound webhooks) + alerts (Mongo: rules, events, endpoints, outbox)
* api (Mongo) + a SQLite readings service
* One service on SQLite only

## Decision Outcome

Chosen option: "api on SQLite and alerts on MongoDB", because alert rules and history are the free-form documents in the demo, and the Mongo outbox claim is the tested case (outbox-mongo.md 3.3). Design call, not measured.

### Consequences

* Good, because Better Auth stays on Prisma 7 SQLite (37/37)
* Good, because only one service sends webhooks, so one outbox
* Bad, because users live in api; alerts must trust api for identity (ADR-0031)
* Bad, because places live in api, so each rule document carries its own location (district id or lat/lon) and the worker never reads api data; places stay an api-only favorites feature
* Bad, because Mongo reads are slower (Prisma 6 getById 2,278 µs, data-layer.md)

### Confirmation

Compose demo works end to end; each service's tests pass on its own database.

## Pros and Cons of the Options

### api SQLite + alerts Mongo

* Good, because uses tested pieces

### api Mongo

* Bad, because Better Auth on Mongo was not tested beyond core (better-auth.md 6)

## More Information

DESIGN.md sections 3 and 13. Evidence paths are relative to `docs/research/`.
