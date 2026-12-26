---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0034. Shared zod schemas in a package with no Nest imports

## Context and Problem Statement

The React forms and the API use the same zod schemas.

## Decision Drivers

* Bundles in the browser
* One schema

## Considered Options

* `packages/schemas` (zod only)
* Schemas inside api

## Decision Outcome

Chosen option: "`packages/schemas`", because a DTO importing `@nestjs/swagger` failed to bundle (`Could not resolve "path"`, validation-nest.md 3.4).

### Consequences

* Good, because same verdict 27/27 between form and API (validation-nest.md 3.4)
* Bad, because 98.7 KB gzip in the SPA; `zod/mini` not tried

### Confirmation

web build imports `@repo/schemas`; a lint rule forbids `@nestjs/*` imports in that package.

## Pros and Cons of the Options

### Package

* Good, because bundles

### Inside api

* Bad, because web would import Nest code

## More Information

DESIGN.md section 7. Evidence paths are relative to `docs/research/`.

2026-12-20: package scope renamed to `@repo/*` (owner pick, impact file C4).

2026-12-26, corrected against the code: The web app imports only types and constants from `@repo/schemas`, and its forms do not run the schemas. The 27/27 and the 98.7 KB come from the spike, not from this app. No lint rule forbids `@nestjs/*` imports in the package. `AGENTS.md` has the rule, and today the package has no such import.
