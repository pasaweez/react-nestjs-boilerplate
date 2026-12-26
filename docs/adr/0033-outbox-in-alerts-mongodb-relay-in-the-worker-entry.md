---
status: superseded by ADR-0042
date: 2026-12-20
decision-makers: the owner
---

# 0033. Outbox in alerts (MongoDB), relay in the worker entry

**Superseded by [ADR-0042](0042-event-outbox-in-api-sqlite-handed-to-events-through-bullmq.md).**

## Context and Problem Statement

Only alerts sends webhooks. The relay could live anywhere.

## Decision Drivers

* Same transaction as the alert event
* Tested claim

## Considered Options

* Outbox collection in alerts, relay in alerts worker
* Relay in a separate app reading another service's DB

## Decision Outcome

Chosen option: "Outbox in alerts, relay in the worker entry", because the Mongo claim with lease gave 0 duplicates in 30/30 runs with 2 processes (outbox-mongo.md 3.3). Design call for the placement.

### Consequences

* Good, because crash cases match SQLite (outbox-mongo.md 3.1)
* Bad, because polling interval and backoff fields are new code

### Confirmation

outbox-mongo.md crash and race tests ported to the alerts test suite.

## Pros and Cons of the Options

### In alerts

* Good, because one DB owner

### Separate relay

* Bad, because cross-service DB access and two Prisma majors in one process

## More Information

DESIGN.md section 6. Evidence paths are relative to `docs/research/`.
