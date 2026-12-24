---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0011. ioredis as the Redis client

## Context and Problem Statement

Queue, cache and Socket.IO each need a Redis client.

## Decision Drivers

* One client for all three uses
* Reconnect behavior

## Considered Options

* ioredis
* node-redis (`redis`)

## Decision Outcome

Chosen option: "ioredis", because owner reason (chat, 2026-12-20): accepted the recommendation, no further reason given. Evidence: BullMQ 6.9.0 ships with ioredis 6.2.0, so one client serves queue, cache and Socket.IO (decisions.md).

### Consequences

* Good, because Socket.IO docs warn of "problems restoring the Redis subscriptions after reconnection" with `redis` (websocket.md 6)
* Good, because fails fast and reconnects after a Redis outage (resilience.md 3.5)
* Bad, because fewer recent authors and 117 open issues vs 70 for node-redis (repo-health.md)

### Confirmation

Compose restart test (R4): api serves through the miss path while Redis is down and uses the cache again after restart.

## Pros and Cons of the Options

### ioredis

* Good, because one client for all uses
* Bad, because weaker repo health

### node-redis

* Good, because healthier repo
* Bad, because the Socket.IO warning

## More Information

A swap touches one function (resilience.md 3.7). Evidence paths are relative to `docs/research/`.
