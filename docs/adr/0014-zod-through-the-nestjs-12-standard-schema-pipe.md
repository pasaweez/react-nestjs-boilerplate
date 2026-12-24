---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0014. zod through the NestJS 12 Standard Schema pipe

## Context and Problem Statement

Request validation must give correct paths, feed OpenAPI, and share schemas with the React forms.

## Decision Drivers

* Correctness
* One schema for form and API
* No extra package with peer risk

## Considered Options

* zod + Nest 12 built-in pipe
* nestjs-zod 5.6.0
* class-validator

## Decision Outcome

Chosen option: "zod through the NestJS 12 built-in Standard Schema pipe, with Scalar as the docs page", because owner reason: no extra package, no peer risk (decisions.md).

### Consequences

* Good, because 26/26 correct paths vs 25/26 for class-validator (validation-nest.md 5)
* Good, because one schema agreed with the React form on 27/27 inputs (validation-nest.md 3.4)
* Good, because about 2,300 vs 1,300 rps (decisions.md)
* Bad, because error items are strings, no structured code (validation-nest.md 5)
* Bad, because no named `components.schemas` (validation-nest.md 5)
* Bad, because zod in the SPA: 98.7 KB gzip vs 21.7 KB (validation-nest.md 3.4)

### Confirmation

Spectral 0 errors on the generated spec; shared-schema test runs the same cases on form and API.

## Pros and Cons of the Options

### Built-in pipe

* Good, because shipped in `@nestjs/common` 12.7.3
* Bad, because weaker error shape

### nestjs-zod

* Good, because error codes and named schemas
* Bad, because peers stop at Nest 11

### class-validator

* Bad, because 2 bad requests passed without `@IsDefined()` and the DTO cannot be bundled for the browser

## More Information

validation-nest.md. Evidence paths are relative to `docs/research/`.
