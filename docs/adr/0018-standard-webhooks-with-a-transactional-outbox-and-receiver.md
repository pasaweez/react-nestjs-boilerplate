---
status: accepted
date: 2026-12-20
decision-makers: the owner
---

# 0018. Standard Webhooks with a transactional outbox and receiver dedup

## Context and Problem Statement

Webhooks go out to customer URLs and come in from another system (example: an issue tracker). They must be signed, retried and idempotent.

## Decision Drivers

* Interop
* No lost events
* No double side effects

## Considered Options

* standardwebhooks libs + outbox
* Hand-written HMAC
* Svix (docs only)

## Decision Outcome

Chosen option: "`standardwebhooks` for signing and verifying, a transactional outbox for sending, dedup on `webhook-id` at the receiver", because owner reason (chat, 2026-12-20): he already used the outbox pattern without knowing its name. Evidence: 16/16 cross-verify pairs and no loss in crash injection (decisions.md). Owner note: he already used this pattern without the name.

### Consequences

* Good, because Mongo: 0 duplicate sends in 30/30 runs with an atomic claim vs 143 to 190 naive (outbox-mongo.md 3.3)
* Good, because resend after send-before-mark kept 1 side effect (security.md 3.3)
* Bad, because no multi-secret rotation in the lib (3 to 5 lines ours)
* Bad, because receiver must retry on P2034 on Mongo (outbox-mongo.md 3.1)
* Bad, because SSRF on customer URLs not tested (security.md 6)

### Confirmation

Crash-injection and 2-worker claim tests from outbox-mongo.md run in CI.

## Pros and Cons of the Options

### standardwebhooks

* Good, because identical bytes to hand HMAC and less code to own
* Bad, because fixed 300 s tolerance

### Hand HMAC

* Good, because about 12 lines
* Bad, because we own the parsing

### Svix

* Neutral, because hosted, not tested

## More Information

Owner note: he already used this pattern without the name (decisions.md). Evidence paths are relative to `docs/research/`.

2026-12-20: the outbox for outbound events now sits in api on SQLite and events keeps the deliveries (ADR-0042, proposed). The libraries and the receiver dedup are unchanged.
