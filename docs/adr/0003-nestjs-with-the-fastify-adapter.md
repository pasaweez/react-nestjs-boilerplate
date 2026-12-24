---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0003. NestJS with the Fastify adapter

## Context and Problem Statement

The API needs routing, DI, modules, validation, OpenAPI, Socket.IO and rate limiting, and a layout agents can follow.

## Decision Drivers

* Documented layout, modules and DI
* Agent success
* Throughput good enough

## Considered Options

* NestJS + Fastify
* NestJS + Express
* AdonisJS
* Fastify
* Hono
* Express

## Decision Outcome

Chosen option: "NestJS with the Fastify adapter", because owner reason (chat, 2026-12-20): NestJS gives a set structure, modules and DI; Fastify for the adapter. Evidence: only NestJS and AdonisJS docs define layout, modules and DI, and the agent trial passed 18/18 (decisions.md, Backend).

### Consequences

* Good, because all TS candidates passed the 11-test contract (framework.md 3.1)
* Good, because nest-fastify 18 to 20k req/s against nest-express about 15k on a quiet machine (decisions.md)
* Good, because trial: 6/6 success for the Nest layout (trials.md 3)
* Bad, because slowest cold start, 901 to 1,054 ms (decisions.md)
* Bad, because Fastify needed two Better Auth workarounds (better-auth.md 5)

### Confirmation

Contract e2e suite passes on the Fastify adapter in CI.

## Pros and Cons of the Options

### NestJS + Fastify

* Good, because modules, DI, testing helpers, Swagger and throttler are official (framework.md)
* Bad, because the slowest cold start

### Fastify

* Good, because fast and small
* Bad, because no documented layout or DI (framework.md)

### Hono

* Good, because zod-openapi is built in
* Bad, because hono-rate-limiter needed a peer override (framework.md 3.1)

## More Information

Request speed did not rank frameworks (framework.md reviewer notes). Evidence paths are relative to `docs/research/`.
