---
status: accepted
date: 2026-12-20
decision-makers: owner, 2026-12-21
---

# 0041. Service roles: api on SQLite, events on MongoDB

## Context and Problem Statement

ADR-0025 split the services so that api ran on SQLite and alerts on MongoDB, because "alert rules and history are the free-form documents in the demo". ADR-0040 removed the demo. The owner then put the `tasks` example in api on SQLite (impact file C2, option B, decisions.md 2026-12-20), and renamed `alerts` to `events`. What does each service own now, where do the jobs that read tasks run, and what does MongoDB still show?

## Decision Drivers

* Show SQLite and MongoDB, each with a real role that survives `pnpm examples:remove`
* No container opens another container's database (kept from ADR-0025)
* The outbox commits in the same transaction as the change that raises the event (ADR-0033 driver)
* Put each claim on the most tested path available

## Considered Options

MongoDB role after option B:

* M1. events keeps webhook endpoints and deliveries, each delivery with its retry state and an embedded attempt log; it fans out each event into one delivery per endpoint and runs the delivery relay
* M2. events keeps webhook endpoints only; api sends webhooks itself
* M3. events also gets a new Mongo-backed example (for example a task activity log)
* M4. drop MongoDB and run everything on SQLite

Where the jobs that read tasks run (reminder scan and send):

* J1. inside the api process, as BullMQ workers next to the `live-push` consumer
* J2. a second api entry (`apps/api/src/worker.ts`) in its own container, like ADR-0026
* J3. in the events worker, calling api `/internal/*` for task data

## Decision Outcome

Chosen options: "M1" and "J1".

M1, because it is the only option that leaves MongoDB a real role after `examples:remove` (endpoints, deliveries, attempt logs are core), keeps the tested Mongo delivery claim (0 duplicates in 20 of 20 runs with 2 worker processes, outbox-mongo.md 3.3), and gives Mongo a document-shaped record (the attempt log array). Design call for the split, not measured.

J1, because the tasks are in api's SQLite file, and J2 would put a second container on that file, which was never tested ("Multi-container access to one SQLite file was never tested", DESIGN.md section 3); J3 adds a call direction (events to api) that ADR-0031 does not cover. Design call, not measured.

Roles:
* api (SQLite, Prisma 7): Better Auth tables, users, API keys, processed webhook ids, the event outbox (`OutboxEvent`, core) and its relay (ADR-0042); examples `tasks`, reminders, triage items.
* events (MongoDB replica set, Prisma 6): webhook endpoints, deliveries with attempt logs, the `fan-out-event` consumer and the delivery relay in its worker entry (ADR-0026). No example code.

### Consequences

* Good, because the tasks example is one hop: api serves `/v1/tasks` from its own database, and accepting a triage item creates the task in the same SQLite transaction
* Good, because MongoDB's role is core, so it stays after `examples:remove`
* Bad, because events no longer owns the outbox; an event crosses a queue from api to events (ADR-0042), which is new and untested
* Bad, because api now writes more (tasks, outbox rows, reminder marks); concurrent writers from 2 or more api processes on one SQLite file through Prisma 7 were not tested (two-services.md 2.5). If they fail, api runs as one instance
* Bad, because api runs BullMQ workers (reminders, outbox relay) in the HTTP process, so a slow job shares the event loop with requests; not measured
* Bad, because Mongo reads are slower (Prisma 6 getById 2,278 µs, data-layer.md); deliveries are not on a user request path, so this matters less than before

### Confirmation

SPEC.md E5 scenarios "Relay dies between the hand-off and the mark" and "Two api processes share one SQLite file"; K3 "Two relays, no duplicate sends" on events; F1 (each service's tests on its own database).

## Pros and Cons of the Options

### M1. Endpoints, deliveries and attempt logs in MongoDB

* Good, because core, survives removal, tested claim
* Bad, because one more hop for each event (api to BullMQ to events)

### M2. Endpoints only in MongoDB

* Good, because no hand-off: api could send from its own outbox
* Bad, because api cannot read the endpoints (they are in Mongo), so it must call events for each event, and Mongo holds one small collection: the "weak" case in impact file C2

### M3. A new Mongo-backed example

* Good, because shows Mongo in an example
* Bad, because it is removed by `examples:remove`, so Mongo has no core role after removal; and it is a feature no source asked for

### M4. Drop MongoDB

* Good, because one database and one Prisma major
* Bad, because breaks the owner's "2 services in the boilerplate to show both" (decisions.md, Data layer)

### J1. Jobs in the api process

* Good, because one owner of the SQLite file
* Bad, because jobs share the HTTP event loop

### J2. Second api entry in its own container

* Good, because jobs scale apart from HTTP
* Bad, because two containers on one SQLite file, untested

### J3. Jobs in events, task data over HTTP

* Good, because all workers in one place
* Bad, because a new events-to-api call per scan, not covered by ADR-0031

## More Information

Supersedes ADR-0025. Spec: `docs/spec/SPEC.md` sections 7 and 7.4. Evidence paths are relative to `docs/research/`.
