---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0026. The worker is a second entry point of the events app

## Context and Problem Statement

Jobs (fan out events into deliveries, relay deliveries) read and write events data. The owner chose one database per service.

## Decision Drivers

* One database per service
* No network hop per data read
* Scale workers apart from HTTP

## Considered Options

* `apps/events/src/worker.ts`, same image, other command
* Separate `apps/worker` that calls events over HTTP
* Separate `apps/worker` sharing the events database

## Decision Outcome

Chosen option: "Second entry point in the events app", because it keeps one owner per database and needs no new network calls. Design call, not measured.

### Consequences

* Good, because same modules and repositories in HTTP and worker processes
* Good, because 2 worker processes on one Mongo were tested for the outbox claim (outbox-mongo.md 3.3)
* Bad, because the structure trial used a separate `apps/worker` (trials.md 1); this shape was not trialled

### Confirmation

Compose runs `events` and `worker` from one image; both pass health checks.

## Pros and Cons of the Options

### Second entry

* Good, because one data owner

### Separate app over HTTP

* Bad, because a network hop per data read

### Shared DB

* Bad, because breaks database per service

## More Information

DESIGN.md section 3. Evidence paths are relative to `docs/research/`.

2026-12-20: `alerts` renamed `events` (ADR-0040); the file name keeps the old word. The jobs listed were pull weather, evaluate rules and relay outbox. Under ADR-0041 the example jobs (due-date reminders) read tasks in api SQLite, so they run in the api process; this entry keeps the core delivery jobs.
