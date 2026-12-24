---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0031. api is the only gateway; internal calls carry a shared token

## Context and Problem Statement

With `mcp()` on, `/token` must be disabled, so other services cannot fetch session JWTs from the same Better Auth instance (better-auth.md 3.9). API keys verify only in-process.

## Decision Drivers

* One identity source
* Few moving parts

## Considered Options

* api forwards to events and serves `/internal/*` for mcp, with a shared internal token
* A second Better Auth instance for MCP
* events calls api get-session per request

## Decision Outcome

Chosen option: "api as the only gateway", because it keeps Better Auth in one process and needs no token minting. Design call, not measured.

### Consequences

* Good, because events and mcp never see cookies
* Bad, because a shared secret plus network isolation, not tested
* Bad, because extra hop for events calls
* Bad, because the mcp container serves its own Protected Resource Metadata (RFC 9728) naming api as the authorization server; in the spike api served it through `auth.handler` and `requireMcpAuth` ran in-process (better-auth.md 3.9), so the split is not tested
* Bad, because mcp verifies MCP access tokens against api's JWKS; inferred from better-auth.md 3.5, which tested session JWTs from a separate process, not MCP access tokens

### Confirmation

e2e: events rejects calls without the internal token; mcp API-key path works through `/internal/api-keys/verify`.

## Pros and Cons of the Options

### Gateway

* Good, because one auth process

### Second instance

* Bad, because two user stores to keep in sync

### get-session per request

* Bad, because about 42 ms p50 per call (better-auth.md 3.11)

## More Information

DESIGN.md section 13 item 6. Evidence paths are relative to `docs/research/`.

2026-12-20: `alerts` renamed `events` (ADR-0040). Under ADR-0041 tasks live in api, so api forwards only webhook endpoint calls to events; events learn about outbound events through BullMQ (ADR-0042), not through this gateway.
