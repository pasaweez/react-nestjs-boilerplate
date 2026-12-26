---
status: superseded by ADR-0040
date: 2026-12-20
decision-makers: the owner
---

# 0001. Bangkok weather app as the demo

**Superseded by [ADR-0040](0040-domain-agnostic-boilerplate-with-removable-examples.md).**

## Context and Problem Statement

The boilerplate needs a demo app that uses all 12 capabilities in plan.md. Quake Watch was picked on 2026-12-19 and replaced on 2026-12-20.

## Decision Drivers

* Keyless public APIs
* Data that changes often enough for live push and a scheduler
* Fits the owner's interest

## Considered Options

* Bangkok weather app (Open-Meteo, Air4Thai, Open-Meteo Air Quality, RainViewer)
* Quake Watch (USGS)
* Weather alert (Open-Meteo only)
* Repo Pulse (GitHub)

## Decision Outcome

Chosen option: "Bangkok weather app", because the owner picked it on 2026-12-20; owner reason (chat, 2026-12-20): he wanted a weather app for Bangkok (wind, rain, temperature, humidity, PM2.5 and other pollutants) built on free APIs. Evidence: keyless calls to all 4 APIs on 2026-12-20 (decisions.md, Scope and framing).

### Consequences

* Good, because all 4 APIs answered without a key on 2026-12-20; Air4Thai has 183 stations, 59 in Bangkok (decisions.md)
* Good, because Open-Meteo has 15-minute current data, so the scheduler and live push have real work (plan.md 22)
* Bad, because all free tiers are non-commercial (plan.md 22)
* Bad, because Air4Thai publishes no data license and its JSON needs non-strict parsing (plan.md 22)
* Bad, because no API sends webhooks, so a partner stub signs inbound webhooks (plan.md 19)

### Confirmation

Step 4 acceptance tests map each of the 12 capabilities to a weather feature (DESIGN.md section 5).

## Pros and Cons of the Options

### Bangkok weather

* Good, because keyless and local to the owner
* Bad, because non-commercial terms

### Quake Watch

* Good, because the feed updates every minute (plan.md 19)
* Bad, because replaced by the owner

### Repo Pulse

* Good, because real signed GitHub webhooks
* Bad, because it needs a token and a public tunnel (plan.md 19)

## More Information

Earlier Quake Watch spikes stay valid as patterns (plan.md 22). TMD APIs were left out: uid/ukey with no documented signup. Evidence paths are relative to `docs/research/`.
