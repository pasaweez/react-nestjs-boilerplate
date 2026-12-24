---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0005. NestJS exceptions and exception filters for errors

## Context and Problem Statement

Errors from upstream calls and domain rules must become typed HTTP responses.

## Decision Drivers

* Onboarding
* Framework pattern
* Compile-time flag of unmapped errors

## Considered Options

* NestJS exceptions + filters
* Effect
* neverthrow

## Decision Outcome

Chosen option: "NestJS exceptions and exception filters", because owner reason: onboarding and the framework's own pattern (decisions.md, Backend).

### Consequences

* Good, because no extra library; filters are documented Nest features
* Good, because @nestjs/http-client has `toHttpException()` (http-client.md, Breaker)
* Bad, because exceptions do not flag an unmapped new error kind at compile time; Effect does (resilience.md 3.3, 5)

### Confirmation

A unit test per filter maps each known error class to its status code.

## Pros and Cons of the Options

### Exceptions

* Good, because no new concepts
* Bad, because the compiler does not catch an unmapped error

### Effect

* Good, because it flagged unmapped errors and gave retry and timeout built in (resilience.md 5)
* Bad, because extra concept load (not measured)

### neverthrow

* Good, because flagged with `assertNever`
* Bad, because PR closure 0.06, last version 2025-02 (resilience.md 5)

## More Information

decisions.md, Backend. Evidence paths are relative to `docs/research/`.
