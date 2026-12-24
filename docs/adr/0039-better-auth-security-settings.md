---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0039. Better Auth security settings

## Context and Problem Statement

The spike found settings that weaken revocation or replay protection.

## Decision Drivers

* Revocation at sign-out
* Replay protection

## Considered Options

* Cookie cache off; `refreshTokenReuseInterval: 0`; MCP token life under 1 h; decide DCR; decide TOTP replay
* Library defaults

## Decision Outcome

Chosen option: "The tightened settings", because cookie cache kept a revoked session alive 5 s+ (up to 300 s), refresh reuse window 30 s, TOTP replay accepted, MCP JWT valid 1 h after sign-out (better-auth.md 3.2, 3.6, 3.9). Not retested.

### Consequences

* Good, because each is one config line
* Bad, because cache off costs about 12 ms per request (better-auth.md 3.11)
* Bad, because TOTP replay needs code or acceptance

### Confirmation

Tests from better-auth.md rerun with the settings.

## Pros and Cons of the Options

### Tightened

* Good, because shorter exposure

### Defaults

* Bad, because the gaps above

## More Information

DESIGN.md section 11. Evidence paths are relative to `docs/research/`.
