---
status: accepted
date: 2026-12-20
decision-makers: owner, 2026-12-21
---

# 0042. Event outbox in api (SQLite), handed to events through BullMQ

## Context and Problem Statement

ADR-0033 put the outbox in alerts (MongoDB) because the alert event was written there. With tasks in api on SQLite (ADR-0041, owner pick C2 option B), the change that raises `task.completed` commits in api. "The solution is for the service that sends the message to first store the message in the database as part of the transaction that updates the business entities." (microservices.io, Transactional outbox, fetched 2026-12-20). api cannot read the webhook endpoints, which stay in events. How does an event get from api's transaction to a signed delivery?

## Decision Drivers

* Same transaction as the change that raises the event
* No container opens another's database
* Keep the tested Mongo delivery claim for the HTTP sends
* At most one delivery per (event, endpoint), even after a crash or a retried job

## Considered Options

* O1. api SQLite outbox, one row per event; an api relay hands each row to BullMQ (`fan-out-event`, job id = event id); events writes one delivery per endpoint (unique on event key and endpoint) and its relay sends
* O2. api SQLite outbox, one row per endpoint; api sends webhooks itself and reads endpoints from events over `/internal` at write time
* O3. api writes the task, then enqueues to BullMQ after commit, with no outbox

## Decision Outcome

Chosen option: "O1", because it keeps the event in the same SQLite transaction as the task change, keeps SQLite and MongoDB each in one container, and keeps the HTTP sends on the Mongo claim that gave 0 duplicates in 20 of 20 runs with 2 workers (outbox-mongo.md 3.3). Design call, not measured.

Mechanism: SPEC.md section 7.4. The api claim is the SQLite statement `UPDATE ... WHERE id = (SELECT ...) RETURNING`, which gave 0 duplicates in 10 of 10 runs with 2 processes on `node:sqlite` (outbox-mongo.md 3.3). BullMQ job ids use no `:` (two-services.md 2.5: `Custom Id cannot contain :`).

### Consequences

* Good, because the event cannot be lost after the task commits (SQLite crash cases, security.md 3.3)
* Good, because a repeat at any step stops at the BullMQ job id or the unique key (`eventKey`, `endpointId`) before a send
* Bad, because two relays and a queue sit between the change and the send; latency not measured
* Bad, because untested: the claim through Prisma 7 `$queryRaw` with the better-sqlite3 adapter; the task and outbox row in one Prisma 7 `$transaction`; 2 or more api processes writing one SQLite file through Prisma 7; the hand-off itself
* Bad, because after `examples:remove` the api outbox has no producer, so no core test covers it

### Confirmation

SPEC.md E5: "Completing a task writes one delivery per endpoint", "A retried request writes no second event", "Relay dies between the hand-off and the mark", "Two api processes share one SQLite file". K3: "Two relays, no duplicate sends".

## Pros and Cons of the Options

### O1. Outbox per event in api, fan-out in events

* Good, because each database has one owner and the sends stay on the tested Mongo claim
* Bad, because new hand-off code

### O2. Outbox per endpoint in api, api sends

* Good, because one relay
* Bad, because api calls events for endpoints inside the write path, and MongoDB keeps only endpoints (ADR-0041 M2)

### O3. Enqueue after commit, no outbox

* Good, because least code
* Bad, because a crash between commit and enqueue loses the event: "the loss window exists only when the queue is a different system from the business DB" (security.md 3.3)

## More Information

Supersedes ADR-0033. Evidence paths are relative to `docs/research/`.

2026-12-21: core raises `user.created` through this outbox, so it keeps a producer after `examples:remove` (SPEC.md K3).

2026-12-22: reversed by the owner. Core has no `user.created`; the outbox stays core with no core producer (SPEC.md section 12).

2026-12-24: the current event path is in `docs/ARCHITECTURE.md` and `docs/SPEC.md` (K3).
