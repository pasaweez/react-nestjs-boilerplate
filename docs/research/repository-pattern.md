# Hand-written repository pattern per service (no ORM)

Written 2026-12-20 by the main session. Question from the owner: instead of one ORM, inject a repository interface and write the data layer by hand per service (Kysely for SQLite services, the official `mongodb` driver for Mongo services); if a service changes database, rewrite that layer. Under the per-service framing (each service uses one database), a service needs only ONE adapter, so the "two adapters per repository" cost from data-layer.md no longer applies.

## Evidence already measured (same harness, same machine, 2026-12-19)

Median latency, µs, one connection (data-layer.md):
- SQLite getById: Kysely 88, Prisma 7 204, MikroORM 321.
- SQLite list recent 200: Kysely 338, Prisma 7 816, MikroORM 1,489.
- SQLite tx user+area: Kysely 334, MikroORM 679, Prisma 7 874.
- Mongo getById: raw driver 1,231 to 1,379 (the 12% gap between the two raw runs is noise), MikroORM 1,776, Prisma 6 2,278.
- Mongo list recent 200: raw driver 4,183 to 4,498, MikroORM 6,052, Prisma 6 7,937.
- Mongo tx: raw driver 5,781 to 6,064, MikroORM 7,683, Prisma 6 10,740.
- RSS: Kysely 117 to 130 MB, the lowest of the TS candidates.
- Lines to add one entity with a relation: Kysely 20 (lowest), MikroORM 27, Prisma 49 (data-layer.md 3.3).

Migrations (data-layer-migrations.md): Kysely Migrator supports down migrations but does not wrap SQLite migrations in a transaction (a failed rebuild left a half-made table); SQL is hand-written. Mongo migrations are hand-written in every tool, ORM or not.

## New probe: compile-time checks (main session, 2026-12-20)

`tsc --noEmit` on a probe file inside `spikes/data-layer/ts` (mongodb 7.10.1, kysely 0.29.10, typed `Collection<AreaDoc>` and `Kysely<DB>`):

| Check | Kysely | mongodb driver |
|---|---|---|
| Wrong field name in a filter | error TS2345 | no error (compiles) |
| Wrong value type in a filter | error TS2345 | error TS2769 |
| Wrong field name in an update (`$set`) | n/a | no error (compiles) |
| Wrong property on a result | n/a | error TS2339 |

So a hand-written Mongo repository has weaker compile-time safety than Kysely, MikroORM or Prisma on field names in filters and updates.

## Reading for the owner

- Fastest on both databases and lowest memory: the hand-written layer (Kysely, raw driver).
- Cost: two different query APIs across the system (Kysely in SQLite services, the driver in Mongo services), so a new developer learns both; Mongo filter and update field names are not checked by the compiler; no ORM features (relation loading, unit of work) unless written by hand.
- The interface and dependency injection are the same in every option, so services stay the same whichever data layer is chosen.
