---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0036. @nestjs/throttler with Redis storage for the public API

## Context and Problem Statement

Public routes need per-client limits across instances (quality goal S5).

## Decision Drivers

* 429 with Retry-After
* Shared across instances

## Considered Options

* @nestjs/throttler + Redis storage
* In-memory throttler

## Decision Outcome

Chosen option: "@nestjs/throttler with Redis storage", because Nest + Fastify with @nestjs/throttler 6.8.0 passed 20 per 10 s then 429 with Retry-After (framework.md 3.1, 5). Redis storage is a design call, not measured.

### Consequences

* Good, because official Nest package
* Bad, because storage package not chosen or tested

### Confirmation

S5 load test with 2 api instances.

## Pros and Cons of the Options

### Redis storage

* Good, because shared limits

### Memory

* Bad, because limits multiply with instances

## More Information

Not recorded in decisions.md. Evidence paths are relative to `docs/research/`.
