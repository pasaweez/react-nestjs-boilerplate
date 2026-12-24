---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0012. argon2id with @node-rs/argon2 for passwords

## Context and Problem Statement

Passwords must be stored at OWASP settings.

## Decision Drivers

* OWASP parameters
* Under one second per hash
* No silent truncation

## Considered Options

* argon2id with @node-rs/argon2
* argon2
* bcrypt

## Decision Outcome

Chosen option: "argon2id with @node-rs/argon2 at m=19456, t=2, p=1", because owner reason (chat, 2026-12-20): he had already settled on argon2 before the research. Evidence: 42 ms at OWASP settings and bcrypt truncating at 72 bytes (decisions.md).

### Consequences

* Good, because stored row `$argon2id$v=19$m=19456,t=2,p=1$...` through Better Auth (better-auth.md 3.2)
* Bad, because about 19 MiB per hash; 8 concurrent logins about 152 MiB (security.md 3.6, inferred)
* Bad, because Better Auth default is scrypt, so a custom hash/verify is needed (5 lines)

### Confirmation

Test reads a user row and asserts the `$argon2id$` prefix and parameters.

## Pros and Cons of the Options

### @node-rs/argon2

* Good, because 42.1 ms median
* Neutral, because loaded machine

### bcrypt

* Bad, because silent truncation at 72 bytes in Node (security.md 3.6)

## More Information

OWASP Password Storage quotes in sources/security.md. Evidence paths are relative to `docs/research/`.
