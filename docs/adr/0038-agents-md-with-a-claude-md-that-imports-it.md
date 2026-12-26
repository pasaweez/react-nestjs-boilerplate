---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0038. AGENTS.md with a CLAUDE.md that imports it

## Context and Problem Statement

The boilerplate ships agent guidance files.

## Decision Drivers

* Claude Code and other agents both read them
* Short files

## Considered Options

* AGENTS.md content + `CLAUDE.md` with `@AGENTS.md`, root and per app
* CLAUDE.md only

## Decision Outcome

Chosen option: "AGENTS.md + importing CLAUDE.md", because Claude Code reads AGENTS.md only when no CLAUDE.md exists (structure.md 3.4).

### Consequences

* Good, because trial files of 47 to 73 lines worked in 18/18 runs (trials.md 5)
* Bad, because two files per place

### Confirmation

CI counts lines (under 150, I2).

## Pros and Cons of the Options

### Both files

* Good, because both agent families read them

### CLAUDE.md only

* Bad, because other agents miss it

## More Information

Not recorded in decisions.md. Evidence paths are relative to `docs/research/`.

2026-12-26, corrected against the code: Only the root has `AGENTS.md` and `CLAUDE.md`. The apps have none. CI does not count lines; `AGENTS.md` has 57.
