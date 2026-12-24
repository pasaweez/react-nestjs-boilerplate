---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0009. BullMQ for queue and scheduler

## Context and Problem Statement

The examples and core need a message-driven worker and a scheduler that runs once per tick across instances.

## Decision Drivers

* Retry, backoff, dead letter, delay, dedup
* Exactly one run per tick with 2 instances
* Runs on Redis already in the stack

## Considered Options

* BullMQ
* NATS JetStream
* Redis Streams
* croner / @nestjs/schedule + lock

## Decision Outcome

Chosen option: "BullMQ", because owner reason: Redis is already in the stack (decisions.md, Infrastructure).

### Consequences

* Good, because scheduler 30 of 30 ticks on 2 instances with no lock code (queue-scheduler.md 3.5)
* Good, because 1,574 jobs/s (decisions.md)
* Good, because killed worker: job retried, 0 lost (queue-scheduler.md 5)
* Bad, because cannot join a SQLite or Mongo transaction, so the outbox stays (security.md 3.3)
* Bad, because Redis ran without persistence in the spike; a Redis restart loses jobs unless AOF is on (queue-scheduler.md 6)

### Confirmation

Compose test: 2 worker instances, scheduler fires once per tick for 5 minutes.

## Pros and Cons of the Options

### BullMQ

* Good, because everything built in
* Bad, because throughput below NATS (within noise)

### NATS JetStream

* Good, because highest jobs/s (2,188 TS)
* Bad, because another server to run

### Redis Streams

* Bad, because loses the job without a hand-written claim loop (queue-scheduler.md 5)

## More Information

decisions.md, Infrastructure libraries. Evidence paths are relative to `docs/research/`.

2026-12-20: Context reworded for the domain-agnostic boilerplate (ADR-0040). The decision is unchanged.
