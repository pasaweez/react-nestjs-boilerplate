---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0024. Official MCP TypeScript SDK as a separate server

## Context and Problem Statement

Agents need tools over MCP.

## Decision Drivers

* Spec revision 2026-07-28
* Input validation
* Auth support

## Considered Options

* Official TS SDK 2.6.0
* Official Go SDK
* mark3labs/mcp-go

## Decision Outcome

Chosen option: "Official TypeScript SDK in its own server", because owner reason (chat, 2026-12-20): no concerns with the recommendation. Evidence: the TS SDK was the only one that rejected lat=200 itself, in 77 lines (decisions.md).

### Consequences

* Good, because Inspector 5/5 on stdio, Streamable HTTP and HTTP with bearer (mcp-apidocs.md 3.1)
* Good, because end-to-end OAuth run with Better Auth `mcp()` (better-auth.md 3.9)
* Bad, because the SDK handler checks no Origin, Host or token; we mount them (sources/mcp-apidocs.md)
* Bad, because client needed a version pin to 2026-07-28 (better-auth.md 3.9)

### Confirmation

MCP Inspector CLI calls every tool in CI.

## Pros and Cons of the Options

### TS SDK

* Good, because zod bounds enforced
* Bad, because v2 is new

### Go SDK

* Bad, because Go only and no 2026-07-28 in discover

## More Information

decisions.md, MCP server. Evidence paths are relative to `docs/research/`.
