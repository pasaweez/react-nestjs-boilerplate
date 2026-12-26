---
status: accepted
date: 2026-12-26
decision-makers: owner
---

# 0049. One image for each app

## Context and Problem Statement

One root `Dockerfile` built two images: `server` for api, events, worker and mcp, and `web` ([ADR-0037](0037-ci-images-to-ghcr-io-and-docker-compose.md)). So no Node service could be built, deployed or rolled back alone, and each container held the code and packages of the others. How do we split the images?

## Decision Drivers

* One service can be deployed and rolled back alone
* An image holds only what its service needs
* A new app does not end up in the images of the others
* Few parts to maintain

## Considered Options

* One image and one Dockerfile for each app
* One `server` image, as before
* One root Dockerfile with a target for each app

## Decision Outcome

Chosen option: "One image and one Dockerfile for each app". It replaces the "Images" part of ADR-0037.

* `api`, `events`, `mcp` and `web`, each from `apps/<app>/Dockerfile`, with the repo root as build context.
* `worker` runs from the `events` image with another command: it is a second entry point of that app ([ADR-0026](0026-the-worker-is-a-second-entry-point-of-the-alerts-app.md)).
* Each file copies and installs only its app and the workspace packages that app uses, by name.
* The production packages are installed in place, not with `pnpm deploy`. `pnpm deploy` copies `@repo/schemas` into `node_modules`, where Node does not run TypeScript files, so the app does not start.
* `server` gets no new versions.

### Consequences

* Good, because a service alone is smaller to pull (2026-12-26, arm64): `api` 196 MB, `events` 172 MB, `mcp` 91 MB. `server` was 277 MB
* Good, because a new app in `apps/` does not end up in an image of another app
* Bad, because the pinned Node image and the pnpm setup are repeated, and must be updated together
* Bad, because a new workspace package must be added to the Dockerfile of each app that uses it
* Bad, because a host that runs the whole stack downloads a little more in total (about 284 MB for the three Node images, 277 MB before), and the build installs packages four times

### Confirmation

`pnpm test:e2e:compose` and `pnpm test:e2e:base-path` build and run all four images. No test checks what an image holds.

## Pros and Cons of the Options

### One `server` image

* Good, because there are fewer images to build and check
* Bad, because all four services update together, and `mcp` carries the packages of `api`

### One root Dockerfile with a target for each app

* Good, because the base image and the install steps are in one place
* Bad, because every app shares one file, and a change for one can break the others
