# Which examples do we need now?

Question: SPEC.md lists examples E2 to E7. Which of them solve a problem today?

Date: 2026-12-24. Decision: build E5 and E7. Defer E2, E3, E4 and E6.

Update, the same day: the owner named a real use, so E2, E3 and E4 are built too, for one api process. See [A real use](#a-real-use). E6 stays deferred.

## What other boilerplates ship

`python3 survey.py` reads the 40 most starred GitHub repos that match "nestjs boilerplate", "starter" or "template", and looks for known packages in their `package.json` files (raw data: `result.json`).

| Capability                        | Example    | With | Without |
| --------------------------------- | ---------- | ---- | ------- |
| Rate limit                        | E2         | 11   | 29      |
| Cache                             | E2         | 7    | 33      |
| HTTP client with retry or breaker | E2         | 1    | 39      |
| Scheduler                         | E3         | 4    | 36      |
| Queue                             | E3, E4     | 7    | 33      |
| Socket.IO or WebSocket            | E4         | 4    | 36      |
| Webhooks                          | E5, E6     | 0    | 40      |
| MCP                               | E7         | 0    | 40      |

Limits: a package in `package.json` does not prove a working example, a feature written by hand is missed, "Webhooks" looks only for a `.ts` path with "webhook" in it, and at most 12 `package.json` files are read per repo.

No capability is in more than 11 of 40. The survey alone supports none of the examples, and least of all E5 and E7.

## Rule we used

Build an example when core already has the part and nothing uses it. Do not add new infrastructure only to have something to show.

| Example               | Already in core                                             | New parts it needs                                        | Decision |
| --------------------- | ----------------------------------------------------------- | --------------------------------------------------------- | -------- |
| E5 `task.completed`   | outbox, relay, fan-out, deliveries, `/settings/webhooks`    | none                                                      | build    |
| E7 task tools         | MCP server, OAuth, API keys, the tool list                  | an internal tasks route                                   | build    |
| E2 holiday check      | none                                                        | rate limiter, breaker, cache, an external API, a date picker | defer |
| E3 reminders          | scheduler and queue, already used by `relay-outbox-events`  | its only output is the live push of E4                    | defer    |
| E4 live updates       | the AsyncAPI generator only                                 | Socket.IO server and client, Redis adapter, live queue    | defer    |
| E6 triage inbox       | none                                                        | inbound webhook check, a table, a page, a sender          | defer    |

Without E5 the webhooks page has no event that a user can pick, only test deliveries. Without E7 the MCP server has one tool, `whoami`.

## What would make a deferred example needed

- E2: the app gets a public route that reads data, or calls an external API. Today the public routes are health, docs, and auth. Better Auth limits the auth routes itself.
- E3: a feature needs a timed job whose result a user sees.
- E4: users say that a page is out of date while it is open.
- E6: a real sender has to call the app.

The design work and the measurements for all of them stay in `docs/`.

## A real use

The owner works on a private production platform of about 20 services. Reading its code on 2026-12-24 gave:

| Example | Found there                                                                                                     | Not found there                             |
| ------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| E2      | several clients for external APIs, one with a retry loop written by hand, some with a time limit and some without | a circuit breaker, a cache of external reads |
| E3      | 7 cron jobs in one NestJS service                                                                               | a queue for them                            |
| E4      | 4 services with a Socket.IO server, used by several web apps                                                    | a Redis adapter: they run as one process    |

So the three examples solve a problem that a team has today. They leave out what that team does not use: the breaker, the Redis adapter, the Redis counts and the extra queues. The limit of this evidence: it is one platform.
