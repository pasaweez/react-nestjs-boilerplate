---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0032. Live push through a BullMQ queue consumed by api

## Context and Problem Statement

Task changes and reminders are raised in api processes (ADR-0041); a client may be connected to a different api instance.

## Decision Drivers

* Only tested parts
* Works with the sharded adapter

## Considered Options

* `live-push` BullMQ queue consumed by api
* Redis emitter from the worker

## Decision Outcome

Chosen option: "`live-push` queue", because BullMQ and the sharded adapter were each tested; the emitter with the sharded adapter was not. Design call, not measured.

### Consequences

* Good, because retries if api is down
* Bad, because one more queue; added latency not measured

### Confirmation

Compose test: a `task.changed` event reaches a browser on a different api instance.

## Pros and Cons of the Options

### Queue

* Good, because tested parts

### Emitter

* Neutral, because untested with sharded adapter

## More Information

DESIGN.md section 6. Evidence paths are relative to `docs/research/`.

2026-12-20: Context and Confirmation reworded for the tasks examples (ADR-0040). The decision is unchanged.

2026-12-24, amended by the owner: not built. With one api process, the code that saves a change sends the event straight to the sockets after the commit. `task.changed` is a signal and the page loads the data over HTTP on every connect, so a lost one needs no retry. A lost `task.reminder` is not shown later; the webhook event of the same name is the lasting one. With two processes, use the adapter of ADR-0010 first; this queue is only needed when a process without sockets must send.
