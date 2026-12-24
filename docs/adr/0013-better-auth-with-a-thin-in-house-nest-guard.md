---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0013. Better Auth with a thin in-house Nest guard

## Context and Problem Statement

The owner needs 2FA, passkeys, social login, JWT/JWKS for other services, and MCP over OAuth and API key. JWT + refresh is not required.

## Decision Drivers

* Required features in one library
* Session revocation
* Single-maintainer risk of the Nest integration

## Considered Options

* Better Auth + in-house guard
* Better Auth + @thallesp/nestjs-better-auth
* Hand-written jose JWT + refresh

## Decision Outcome

Chosen option: "Better Auth with a thin in-house Nest guard", because the owner picked Better Auth on 2026-12-20 (owner reason (chat, 2026-12-20): 2FA, passkeys and social login are the new auth standard and must be in the boilerplate; JWT + refresh is not required. Evidence: all suites passed in better-auth.md 3.1). The in-house guard is the plan recorded in decisions.md, to cut the single-maintainer risk of nestjs-better-auth.

### Consequences

* Good, because core 37/37, browser 22/22, extras 8/8, MCP 26/26, JWKS 5/5 (better-auth.md 3.1)
* Good, because sign-out kills the session at once (better-auth.md 3.2)
* Bad, because guard p50 42 ms at 16 connections vs jose 2 ms (better-auth.md 3.11)
* Bad, because TOTP replay in the same window accepted; MCP tokens live 1 h after sign-out (better-auth.md 3.6, 3.9)
* Bad, because 15 tables (better-auth.md 3.10)

### Confirmation

The guard has its own tests: 401 on private routes, no session lookup on `@Public()` routes.

## Pros and Cons of the Options

### Better Auth + own guard

* Good, because all features pass
* Bad, because we maintain the guard

### nestjs-better-auth

* Good, because ready-made
* Bad, because 83% of commits by one author (better-auth.md 4)

### jose

* Good, because 2 ms guard
* Bad, because no users, cookies, 2FA, passkeys or OAuth (better-auth.md 5)

## More Information

decisions.md; better-auth.md. Evidence paths are relative to `docs/research/`.
