---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0004. Folders follow NestJS feature modules

## Context and Problem Statement

Code inside each Nest app can be grouped by feature or by layer.

## Decision Drivers

* Agents place code correctly
* Matches the framework's docs

## Considered Options

* NestJS feature modules (`src/<feature>/`)
* Layer-first (`controllers/`, `services/`)
* Feature-first under `src/features/`

## Decision Outcome

Chosen option: "NestJS feature modules", because owner reason (chat, 2026-12-20): follow the NestJS way. Evidence: no official source prefers either style and the trial found no difference (decisions.md, Backend).

### Consequences

* Good, because NestJS: "Modules are the recommended way to organize your components." (structure.md 3.1)
* Good, because all three trial layouts: 6/6 success, 0 wrong-place edits (trials.md 3)
* Bad, because the trial was too easy to rank layouts (trials.md 6)

### Confirmation

Placement rules in AGENTS.md; a CI check counts edits outside allowed folders in agent runs (DESIGN.md section 7).

## Pros and Cons of the Options

### Feature modules

* Good, because it is Nest's default
* Neutral, because no measured difference

### Layer-first

* Good, because fewest tool calls in the trial (10.3 mean)
* Bad, because an endpoint touches four folders (trials.md 5)

## More Information

decisions.md, Backend. Evidence paths are relative to `docs/research/`.
