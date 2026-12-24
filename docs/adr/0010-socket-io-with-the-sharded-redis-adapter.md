---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0010. Socket.IO with the sharded Redis adapter

## Context and Problem Statement

Live push must reach clients on every API instance.

## Decision Drivers

* Cross-instance delivery
* Docs recommendation
* Works with ioredis

## Considered Options

* Sharded Redis adapter
* Classic Redis adapter
* Redis Streams adapter

## Decision Outcome

Chosen option: "Socket.IO with the sharded Redis adapter", because owner reason (chat, 2026-12-20): follow what the official Socket.IO docs recommend. Evidence: the Socket.IO docs: "For new developments, we recommend using the sharded adapter" (decisions.md; websocket.md 3.1).

### Consequences

* Good, because 0 of 60,000 messages lost for all adapters at 1,000 clients (websocket.md 3.5)
* Bad, because only the streams adapter recovered missed messages after a restart (websocket.md 5)
* Bad, because needs Redis 7.0+

### Confirmation

Compose test: a message emitted on api instance 1 reaches a client on instance 2.

## Pros and Cons of the Options

### Sharded

* Good, because docs recommend it
* Bad, because no connection state recovery

### Streams

* Good, because recovered the missed message after restart
* Bad, because not the docs' default for new work

## More Information

decisions.md, Infrastructure libraries. Evidence paths are relative to `docs/research/`.

2026-12-24, amended by the owner: built for one api process, without an adapter (`apps/api/src/live/live.gateway.ts`). The clients use WebSocket only, so a second process needs no sticky sessions. For that second process, add only the sharded adapter: `LiveGateway.send` stays the same, because `fetchSockets()` then returns the sockets of every process, with the handshake that the session check needs. That handshake holds the session cookie, so it crosses Redis: keep Redis private. Checked in review with two servers on Socket.IO's in-memory cluster adapter, not with Redis. Until then a page connected to one process misses a change made in the other, until its next load.
