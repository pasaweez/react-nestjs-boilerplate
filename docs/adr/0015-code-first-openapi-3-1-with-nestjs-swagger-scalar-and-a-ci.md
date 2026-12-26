---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0015. Code-first OpenAPI 3.1 with @nestjs/swagger, Scalar and a CI drift check

## Context and Problem Statement

REST docs must live in git, be checked in CI, and feed the frontend client.

## Decision Drivers

* Spec in git
* Drift fails CI
* Agent-readable

## Considered Options

* Code-first @nestjs/swagger
* Spec-first YAML + codegen

## Decision Outcome

Chosen option: "Code-first `@nestjs/swagger` (OpenAPI 3.1), drift check in CI, Scalar UI", because owner reason (chat, 2026-12-20): he finds the stock Swagger UI ugly and wanted a nicer docs page (Scalar). Evidence: the drift proof gave OK, DRIFT exit 1, OK and Spectral 0/0 (decisions.md; mcp-apidocs.md 3.3).

### Consequences

* Good, because fresh agent wrote a correct client call from the Nest spec (mcp-apidocs.md 3.5)
* Bad, because code-first needs operationId, description, servers and contact added in code (8 warnings raw)
* Bad, because optional query params emitted as required unless `@ApiQuery` is added (mcp-apidocs.md 3.3)
* Bad, because `webhooks` block in code-first tools not tested (mcp-apidocs.md 3.4)

### Confirmation

CI regenerates `openapi.json` and runs `git diff --exit-code`.

## Pros and Cons of the Options

### Code-first

* Good, because one source of truth in code
* Bad, because metadata must be added by hand

### Spec-first

* Good, because type errors on drift in Go and TS
* Bad, because hand-written YAML and handlers

## More Information

decisions.md, API docs and client. Evidence paths are relative to `docs/research/`.

2026-12-26, corrected against the code: The drift check is `pnpm spec:check`, which runs `node dist/spec.js --check` in `apps/api`. It does not use `git diff --exit-code`, and it also checks `asyncapi.yaml`. CI and `pnpm check` run it.
