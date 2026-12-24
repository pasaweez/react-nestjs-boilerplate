---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0035. SSRF controls for customer webhook URLs

## Context and Problem Statement

Customers register URLs that the worker calls. The spec warns about SSRF; nothing was tested (security.md 6).

## Decision Drivers

* Block internal targets
* Follow the spec

## Considered Options

* https only, DNS resolve and block private ranges at register and send, no redirects, 15 to 30 s timeout
* Egress proxy
* No controls

## Decision Outcome

Chosen option: "The listed controls", because the spec: "Webhooks implementations are especially vulnerable to SSRF" (sources/security.md). Design call, not measured.

### Consequences

* Good, because no new service
* Bad, because DNS rebinding between check and send unless the IP is pinned

### Confirmation

A spike posts to 127.0.0.1, 169.254.169.254, a private IP and a redirecting URL and expects all blocked.

## Pros and Cons of the Options

### Controls in code

* Good, because no new service

### Egress proxy

* Good, because stronger
* Bad, because another container

## More Information

DESIGN.md section 11. Evidence paths are relative to `docs/research/`.
