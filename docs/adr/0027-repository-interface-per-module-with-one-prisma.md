---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0027. Repository interface per module with one Prisma implementation

## Context and Problem Statement

Prisma must stay out of controllers and services so a database switch touches one folder per module.

## Decision Drivers

* Thin
* Compile-time check
* Testable with fakes

## Considered Options

* Interface + Symbol token + one `*.prisma-repository.ts` per module
* Generic base repository
* Prisma client injected into services

## Decision Outcome

Chosen option: "Interface + token + one Prisma file per module, explicit `@Inject`", because DI is the same in every data-layer option (repository-pattern.md) and missing methods fail to compile (data-layer.md 3.3). Design call, not measured as a whole.

### Consequences

* Good, because services test against in-memory fakes
* Good, because no base class: with one database per service each interface has exactly one implementation, so a base class has nothing to share (design call, not measured)
* Bad, because one more file per module
* Bad, because mapping from Prisma rows to schema types by hand where they differ

### Confirmation

Oxlint `no-restricted-imports` allows the Prisma client only in `*.prisma-repository.ts` and `prisma.service.ts` (not tested).

## Pros and Cons of the Options

### Interface per module

* Good, because switch stays in one file per module

### Base repository

* Bad, because one implementation per interface leaves nothing to share; no report measured one

### Prisma in services

* Bad, because a switch touches every service

## More Information

DESIGN.md section 9 has the code sketch. Evidence paths are relative to `docs/research/`.

2026-12-24: no Oxlint rule checks the Prisma imports. A reviewer checks them.
