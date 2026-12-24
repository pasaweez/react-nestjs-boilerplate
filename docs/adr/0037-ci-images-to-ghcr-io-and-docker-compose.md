---
status: proposed
date: 2026-12-20
decision-makers: proposed by the Step 3 design agent; the owner decides
---

# 0037. CI images to ghcr.io and docker compose

## Context and Problem Statement

Capability 12 asks for CI that pushes images and a compose stack.

## Decision Drivers

* Per-app images
* Pruned builds

## Considered Options

* GitHub Actions with build-push-action to ghcr.io + compose.yaml
* No registry

## Decision Outcome

Chosen option: "The tooling.md workflow and a root compose.yaml", because it lints clean with actionlint (tooling.md 3.6). Not run: the push waits for a GitHub repo (plan.md 22).

### Consequences

* Good, because turbo prune Dockerfiles measured (tooling.md 3.5)
* Bad, because never run in GitHub; P5 size target unresolved

### Confirmation

First CI run pushes and pulls one image.

## Pros and Cons of the Options

### ghcr.io

* Good, because GITHUB_TOKEN login

### None

* Bad, because capability 12 unmet

## More Information

Not recorded in decisions.md; listed by the owner in the task brief. Evidence paths are relative to `docs/research/`.
