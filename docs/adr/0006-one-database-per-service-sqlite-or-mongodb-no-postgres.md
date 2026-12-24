---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0006. One database per service: SQLite or MongoDB, no Postgres

## Context and Problem Statement

The team moved to SQLite plus MongoDB. The owner first asked for a DB switch by config, then reframed.

## Decision Drivers

* Team uses SQLite and MongoDB, not Postgres
* Switching a service's DB is rare

## Considered Options

* Database per service (SQLite or MongoDB)
* One app with DB_TYPE switch across SQLite, MongoDB, Postgres

## Decision Outcome

Chosen option: "Database per service", because the owner: each service uses SQLite or MongoDB (about 50/50), switching later is rare, and the team does not use Postgres (decisions.md, Scope).

### Consequences

* Good, because each service needs one adapter, not two (repository-pattern.md)
* Good, because no Postgres container in the stack
* Bad, because quality goals F1 and M4 must be rewritten (DESIGN.md section 13)
* Bad, because a switch means a schema rewrite and a data move (data-layer-onelib.md 3.9)

### Confirmation

The boilerplate ships one SQLite service and one MongoDB service, each with its own tests.

## Pros and Cons of the Options

### Per service

* Good, because matches how the team works
* Bad, because two databases to run in dev

### DB_TYPE switch

* Good, because one app runs anywhere
* Bad, because every repository needs adapters per DB (data-layer.md)

## More Information

decisions.md, Scope and framing; plan.md 22. Evidence paths are relative to `docs/research/`.
