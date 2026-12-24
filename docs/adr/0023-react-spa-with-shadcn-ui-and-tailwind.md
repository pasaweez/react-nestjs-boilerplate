---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0023. React SPA with shadcn/ui and Tailwind

## Context and Problem Statement

The frontend stack for the boilerplate.

## Decision Drivers

* Owner already uses it

## Considered Options

* React + shadcn/ui + Tailwind on Vite
* Next.js (compare only)

## Decision Outcome

Chosen option: "React SPA with shadcn/ui and Tailwind", because the owner had already chosen shadcn/ui + Tailwind (plan.md 13). The build tool (Vite) is not a recorded pick: plan.md 13 lists it as open, and every frontend spike used Vite.

### Consequences

* Good, because Vite builds were byte-identical to `vp build` (vite-plus.md 3.4)
* Good, because nginx image 102 MB (tooling.md 3.5)
* Bad, because Vite is assumed, not picked; it needs an owner confirmation (DESIGN.md section 13)

### Confirmation

Playwright + axe scan per page (quality goal I3).

## Pros and Cons of the Options

### React SPA

* Good, because separate backend fits a static SPA (router.md 5)

### Next.js

* Neutral, because compare only, not built

## More Information

plan.md section 13. Evidence paths are relative to `docs/research/`.
