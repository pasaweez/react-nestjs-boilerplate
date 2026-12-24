---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0028. Folder tree and placement rules

## Context and Problem Statement

The boilerplate needs a fixed tree and rules for where new code goes.

## Decision Drivers

* Agents place code correctly
* Turborepo layout
* DB per service

## Considered Options

* DESIGN.md section 7 tree
* structure-trees.md tree A (shared packages/db)

## Decision Outcome

Chosen option: "The DESIGN.md section 7 tree and its 10 rules", because agents kept such rules in 18 of 18 runs (trials.md 3) and the tree follows the owner's later picks. Design call for rules 5 to 7 and 10.

### Consequences

* Good, because `apps/` and `packages/` per Turborepo docs (structure.md 3.1)
* Bad, because no trial on this exact tree

### Confirmation

An agent trial (M1, M2, M3) on the built boilerplate.

## Pros and Cons of the Options

### Section 7 tree

* Good, because matches DB per service and code-first spec

### structure-trees.md A

* Bad, because a shared DB package and a hand-edited spec contradict later picks

## More Information

DESIGN.md section 1 lists what changed. Evidence paths are relative to `docs/research/`.

2026-12-20: examples live under `examples/` folders and register only in `src/examples.ts` (ADR-0040).

2026-12-24: the current tree and rules are in `docs/ARCHITECTURE.md`.
