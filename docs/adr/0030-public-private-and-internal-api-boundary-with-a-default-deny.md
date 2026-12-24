---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0030. Public, private and internal API boundary with a default-deny guard

## Context and Problem Statement

The API has public, private, auth, webhook and internal routes.

## Decision Drivers

* Default deny
* No session lookup on public routes
* Internal routes not exposed

## Considered Options

* Global SessionGuard + `@Public()`; `/v1/public`, `/v1`, `/internal` prefixes
* nestjs-better-auth global guard + `@AllowAnonymous()`

## Decision Outcome

Chosen option: "In-house guard with `@Public()` and path prefixes", because the library guard calls `getSession` before checking anonymous routes (better-auth.md 3.12). Design call, not measured.

### Consequences

* Good, because S1 test can list every non-public operation from `openapi.json`
* Bad, because we own the guard code and the two Fastify fixes (better-auth.md 3.2, 3.4)

### Confirmation

e2e: every non-public operation returns 401 with no data; public routes make 0 session queries.

## Pros and Cons of the Options

### Own guard

* Good, because no single-maintainer dependency

### Library guard

* Bad, because 83% one author and lookup on public routes

## More Information

DESIGN.md section 10. Evidence paths are relative to `docs/research/`.
