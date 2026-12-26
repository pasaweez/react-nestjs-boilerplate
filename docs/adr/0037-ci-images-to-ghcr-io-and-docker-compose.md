---
status: accepted
date: 2026-12-24
decision-makers: the owner
---

# 0037. CI images to ghcr.io and docker compose

## Context and Problem Statement

Capability 12 asks for CI that pushes images and a compose stack. The monorepo has five processes (api, events, worker, mcp, web). Which images do we publish, under which names and tags, and what does a release contain?

## Decision Drivers

* Names that people know from similar projects
* A test version never reaches people who ask for the stable one
* It works in a copy made from the template, with no edit to the workflow
* Few parts to maintain

## Considered Options

* Names: `<repo>-<part>`, `<repo>/<part>`, `<part>`
* Images: one per process, or one `server` image and one `web` image
* Build: Docker's reusable workflow (`docker/github-builder`), or our own build and merge jobs
* Notes: a draft from a template plus GitHub's list, or a changelog tool (changesets, release-please, git-cliff)

## Decision Outcome

* Names: `ghcr.io/<owner>/<repo>-<part>`. It is the most common form in the survey (10 of 16).
* Images: `server` and `web`. The four Node processes share their code and packages, and compose already picks the command. Immich also runs several roles from one server image.
* Tags: git tag `vX.Y.Z`, image tag `X.Y.Z`. Final versions also move `X.Y` and `latest`. A release candidate is `X.Y.Z-rc.N`, gets only that tag, and is a GitHub pre-release. No `0` tag.
* Build: `docker/github-builder`, pinned by commit, on a pushed `v*` tag, for amd64 and arm64.
* Notes: the workflow opens a draft after the images are pushed. A person fills in the template and publishes.

The rules and steps are in `docs/RELEASING.md`.

### Consequences

* Good, because a release without its images cannot appear: the draft comes last
* Good, because the build signs where the image came from, with no code of ours
* Bad, because `server` is 297 MB to pull (2026-12-24, arm64), over the P5 goal of 200 MB. It was about 620 MB before the dev packages were removed
* Bad, because one image means all four processes update together
* Bad, because the API address is built into `web`, so the published image works only with an API on `localhost:3000`
* Bad, because the build depends on Docker's workflow, which installs its own tools when it runs

### Confirmation

`v0.1.0-rc.1` is pushed, pulled without a login, and started with `compose.images.yaml`, before `v0.1.0`.

## Pros and Cons of the Options

### `<repo>/<part>`

* Good, because the parts are grouped under the repo
* Bad, because it is rarer (2 of 16), and registries such as Docker Hub allow only two levels

### `<part>`

* Bad, because it needs an organization with one product: `ghcr.io/pasaweez/server` does not say which project it is

### One image per process

* Good, because each could be smaller
* Bad, because four of them would hold nearly the same files, and every release would build and check five images

### A changelog tool

* Bad, because it adds a tool and a rule for every pull request. Of 41 surveyed repos, 9 have the config of one

## More Information

Survey and sources: `spikes/release-prior-art/README.md`. Replaces the proposal of 2026-12-20 (one image per app, `turbo prune`), which was measured in `docs/research/tooling.md` 3.5 but never run on GitHub.

2026-12-26, amended ([ADR-0046](0046-an-nginx-gateway-is-the-way-in-to-the-compose-stack.md)): the API address is no longer built into the release `web` image. The web app calls the origin of the page, so the image works on any origin with an empty `BASE_PATH`.

2026-12-26, amended ([ADR-0049](0049-one-image-for-each-app.md)): there is no `server` image any more. Each app has its own image and Dockerfile, and `worker` uses the one of `events`. Names, tags, build workflow and notes stay.
