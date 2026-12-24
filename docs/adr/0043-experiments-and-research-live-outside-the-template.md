---
status: accepted
date: 2026-12-24
---

# 0043. Experiments and research live outside the template

## Context and Problem Statement

The repository is a template: a new project starts with a copy of every file on `main`. On 2026-12-24, 2,636 of 2,966 files were experiments, results and research notes. Nothing in the code, the tests or CI read them. Where should they live?

## Decision Drivers

* A new project should start with files it needs
* A coding agent finds old experiments when it searches, and reads long documents to find a short rule
* A decision record needs its evidence

## Considered Options

* Keep them on `main`
* Remove them from `main` and link to the last commit that has them
* Rewrite the git history without them

## Decision Outcome

Chosen option: "Remove them from `main` and link to the last commit that has them".

* The archive is [commit d1bdd93](https://github.com/pasaweez/react-nestjs-boilerplate/tree/d1bdd93b113c8db5e484ad1ee2a850dedfbc58bb).
* `docs/ARCHITECTURE.md` and `docs/SPEC.md` replace the long design and spec. They say what is true now, with no history.
* A new experiment lives in its own repository. The decision record gives its result and a link.

### Consequences

* Good, because a new project starts with about 320 files, not 2,966
* Bad, because the evidence is one link away, and that link needs GitHub

### Confirmation

A reviewer checks that a pull request adds no experiment or research folder.

## Pros and Cons of the Options

### Keep them on main

* Good, because code and evidence are together
* Bad, because each new project must delete them. None of 8 similar public boilerplates had such a folder (GitHub file lists, 2026-12-24)

### Rewrite the git history

* Good, because a clone gets smaller
* Bad, because a full clone is only 4.6 MiB, and a rewrite breaks the release tag, the commit in the published images and every link
