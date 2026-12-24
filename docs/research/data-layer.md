# Data layer: DB_TYPE=postgres|sqlite|mongodb with no service-code change

Run date 2026-12-19. Measurements only. No final pick (the owner picks). Raw numbers: `results/data-layer-2026-12-19.json`. Sources: `docs/research/sources/data-layer.md`. Spikes and rerun commands: `spikes/data-layer/README.md`.

## 1. Question and candidates

Can one service and one test suite run on Postgres, SQLite and MongoDB with only the adapter changing, and what does each choice cost in speed, memory and effort? Domain: User, WatchArea (-> User), Quake (USGS string id), plus Alert (-> WatchArea, -> Quake) for the DX test. Ids are strings at the interface everywhere.

| Group | Candidate | Version | Postgres | SQLite | Mongo |
|---|---|---|---|---|---|
| TS one-ORM | MikroORM | 7.2.16 | yes | yes (`@mikro-orm/sqlite`) | yes (`@mikro-orm/mongodb`) |
| TS one-ORM | TypeORM | 1.1.4 | yes | yes (better-sqlite3) | yes, with workarounds (3.4) |
| TS one-ORM | Prisma | 7.10.1 (SQL), 6.19.3 (Mongo) | yes (adapter-pg) | yes (adapter-better-sqlite3) | Prisma 6.19.3 only, separate schema and client |
| TS two-adapter | Drizzle 0.45.4 + `mongodb` 7.10.1 | built fully | yes | yes | raw driver |
| TS two-adapter | Kysely 0.29.10 + `mongodb` 7.10.1 | built fully | yes | yes | raw driver |
| Go | GORM 1.31.2 | | yes | yes | no (mongo-go-driver) |
| Go | bun 1.3.0 | | yes | yes | no |
| Go | sqlc 1.31.1 (pgx/v5 and database/sql) | | yes | yes, "Beta" | no |
| Go | ent 0.14.6 | | yes | yes | no (Gremlin only, experimental) |
| Go | mongo-go-driver v2.11.0 | the Mongo adapter behind all four | | | yes |

Environment: Apple M3, 16 GB, macOS 27.2; Node 24.20.0, Go 1.27.5, hyperfine 2.0.0, TypeScript 7.1.2. Postgres 17 and Mongo 7.0.50 (single-node replica set `rs0`) in Docker, each limited to 2 CPUs and 2 GB (`bench/compose.yml`); SQLite 3.54.1 file in WAL mode. Seed: 1,000 users, 5,000 areas (250 users x 20), 50,000 quakes, through each candidate's own repositories. Both Drizzle and Kysely were built fully and benchmarked. Verified from docs: sqlc, GORM, ent and bun support Postgres and SQLite; none supports MongoDB (S6 to S9), so each Go option is paired with the same mongo-go-driver v2 adapter. Nothing was skipped from the candidate list.

## 2. Method

- One interface per entity per language (`ts/src/shared/domain.ts`, `go/internal/domain/domain.go`). One contract suite per language (`contract.ts`, `contract.go`): create user, unique-email violation maps to one typed error (`DuplicateEmailError` / `ErrDuplicateEmail`), create area, list areas by user, idempotent upsert by USGS id, last-24h quakes with mag >= X newest first, transaction commit, transaction rollback (user + area vanish and the email is free again), duplicate email inside a transaction. The suite has no DB branches.
- Latency: 250 warm-up rounds, then 1,000 measured rounds; per round every op runs once per candidate, candidates run in the same process, start order rotated each round; 5 runs per DB; ops: get by id, list areas (20 rows), insert quake, upsert quake, list recent (200 rows), transaction create user+area. One connection per candidate except where the library pools by default. Median of the 5 per-run medians, min..max of per-run medians (spread), pooled p95/p99. A 95% CI on the pooled median exists in the JSON (`ci95_low_us`, `ci95_high_us`).
- Concurrency: 16 and 64 in-process callers, get-by-id and list-recent-200, 3,000 ops per run after 300 warm-up, 5 runs, default pool vs pool 10 (SQLite has one connection, pool not varied).
- RSS: `process.memoryUsage().rss` (TS) or `ps` (Go) after 250 warm-up rounds of all six ops; 3 processes, median. Cold start: hyperfine, 3 warm-up, 20 runs, process start to the first get-by-id and exit.
- DX: added the Alert entity (relation to WatchArea, plain or FK link to Quake) to every candidate on all 3 DBs and counted added lines with `git diff --numstat` against baseline commit 472cddb.
- Rerun: see the spike README. Order matters because contract tests recreate the databases.

## 3. Results

### 3.1 Switch test (metrics 1 to 3)

Result: all 5 TS candidates pass the same suite on all 3 DBs (5 x 3 x 9 = 135 tests). All 4 Go candidates pass 4 x 3 x 9 = 108 subtests. Service-facing code differences between DBs: 0 lines, because the suite (standing in for the service) only sees the interface. The cost is in the adapters:

| Candidate | Lines per DB-specific piece (baseline, before Alert) | Notes |
|---|---|---|
| Kysely | shared SQL repos 58; Postgres setup 28; SQLite setup 33; Mongo repos 76 (shared with Drizzle); glue 11 | Mongo is a second full implementation of the repos. SQL pair shares one repo file. |
| Drizzle | Postgres file 65; SQLite file 70; Mongo 76 (shared); glue 11 | Table definitions and repos are written twice (pg-core vs sqlite-core). |
| MikroORM | repos shared by all 3 DBs 56; SQL entities 25; Mongo entities 28; config 42 | Only the entity files and the driver config differ. Repos are one file. |
| TypeORM | SQL entities 31; SQL repos (pg+sqlite) 42; Mongo entities+repos 62; config 34 | Mongo is a second implementation (`MongoRepository`, `ObjectId`). |
| Prisma | 3 schema files 44 / 44 / 46; repos shared 40; open+config 56 | Provider cannot be an env var, so one schema per provider and 3 generated clients (2 major versions). |
| GORM | repos (pg+sqlite) 133; open/setup 78; Mongo adapter 200 | |
| bun | repos (pg+sqlite) 149; open/setup 90; Mongo adapter 200 | |
| sqlc | Postgres repo 120; SQLite repo 115; open/setup 80; SQL files and yaml 54; Mongo adapter 200 | Generated code (628 lines for the base entities) lives in two packages, so there are two adapters. |
| ent | repos (pg+sqlite) 102; open/setup 76; schema 48; Mongo adapter 200 | Generated code is large (15,227 lines in `ent/`). |

Shared code: TS interfaces + contract suite 161 lines, Go 265 lines.

What breaks, found by running it:
- Drizzle + better-sqlite3: `db.transaction(async tx => ...)` throws `Transaction function cannot return a promise` and writes nothing (probe `src/probe/drizzle-sqlite-tx.ts`). The adapter uses manual `BEGIN/COMMIT/ROLLBACK` on the single connection; this passes the suite.
- TypeORM on Mongo: `synchronize: true` fails with `MongoServerError ... The field 'sparse has value sparse: null, which is not convertible to bool` (TypeORM 1.1.4 with `mongodb` 7.10.1). Collections and indexes are created with the raw driver instead.
- MikroORM, Prisma, Kysely, Drizzle: no failure in the suite.
- Prisma: the Mongo client is generated by Prisma 6.19.3 and needs its own `@prisma/client@6` runtime copied next to it (`scripts/postbuild.sh`), because the app's `@prisma/client` is 7.10.1. The three generated clients are three different TypeScript types; the shared repo code is typed against one and the others are cast (`makeLayer(client: unknown)`).

Migrations per DB (what each tool was asked to do here; real migration files were not generated unless stated):

| Candidate | Postgres / SQLite | Mongo | Workflows |
|---|---|---|---|
| MikroORM | `orm.schema.create()`; Migrator package `@mikro-orm/migrations` (not run) | `orm.schema.create()` made collections and indexes; Migrator is a separate package `@mikro-orm/migrations-mongodb` (S4, not run) | 2 packages |
| TypeORM | `synchronize` | `synchronize` fails (above); raw driver used | 1 for SQL, none working for Mongo |
| Prisma | `prisma db push` (v7 CLI) | `prisma db push` (v6.19 CLI); S2 says Mongo uses `db push` | 2 CLIs, 3 schemas |
| Drizzle / Kysely | hand-written DDL in the spike (drizzle-kit and Kysely Migrator not run) | raw driver `createCollection` + `createIndex` | 1 SQL tool + manual Mongo |
| GORM | `AutoMigrate` | raw driver | |
| bun | `NewCreateTable` | raw driver | |
| sqlc | hand-written `schema.*.sql`, one per engine | raw driver | |
| ent | `Schema.Create` | raw driver | |

Mongo needs a replica set for transactions in every candidate: standalone `mongod` 7 rejected a transaction (`This MongoDB deployment does not support retryable writes. Please add retryWrites=false`, from the raw driver; `results-raw/mongo-gates.txt`), and S1, S2, S3 say the same. The spikes run `rs0` with one node (`bench/up.sh`). MongoDB 7 also needs collections to exist before they are used in a transaction; setup creates them.

### 3.2 Speed (metrics 4 to 11)

Median latency in microseconds, one connection, 5 runs x 1,000 rounds. Spread (min..max of the 5 per-run medians), p95 and p99 are in the JSON. Typical spread between runs is 5% to 30% for Postgres/SQLite and larger for Mongo and for Go (Go run medians up to 4x apart on Mongo/Postgres: the Docker VM jitters between runs). Kysely and Drizzle share one Mongo adapter, yet Mongo get-by-id reads 1379 vs 1231: that 12% is the noise floor between candidates on Mongo.

TS, Postgres:

| Candidate | getById | list 20 areas | insert quake | upsert quake | list recent 200 | tx user+area |
|---|---|---|---|---|---|---|
| Kysely | 617 | 743 | 981 | 1172 | 1698 | 2471 |
| Drizzle | 716 | 887 | 1057 | 1357 | 1772 | 2597 |
| TypeORM | 827 | 1028 | 1154 | 1277 | 2179 | 2701 |
| Prisma 7 | 1002 | 1115 | 1468 | 1693 | 2209 | 3700 |
| MikroORM | 1154 | 1446 | 2243 | 1529 | 3712 | 3296 |

TS, SQLite:

| Candidate | getById | list 20 areas | insert quake | upsert quake | list recent 200 | tx user+area |
|---|---|---|---|---|---|---|
| Kysely | 88 | 109 | 136 | 186 | 338 | 334 |
| Drizzle | 112 | 168 | 145 | 233 | 523 | 318 |
| TypeORM | 115 | 141 | 155 | 189 | 635 | 320 |
| Prisma 7 | 204 | 246 | 290 | 372 | 816 | 874 |
| MikroORM | 321 | 375 | 334 | 328 | 1489 | 679 |

TS, Mongo (Kysely and Drizzle use the same raw-driver adapter; Prisma is v6.19 here, so its Mongo row is a different major from its SQL rows):

| Candidate | getById | list 20 areas | insert quake | upsert quake | list recent 200 | tx user+area |
|---|---|---|---|---|---|---|
| Drizzle (raw driver) | 1231 | 1462 | 3083 | 3238 | 4183 | 5781 |
| Kysely (raw driver) | 1379 | 1690 | 3275 | 3319 | 4498 | 6064 |
| TypeORM | 1467 | 1658 | 3332 | 3377 | 4668 | 6147 |
| MikroORM | 1776 | 2253 | 3777 | 3522 | 6052 | 7683 |
| Prisma 6.19 | 2278 | 2906 | 6418 | 8576 | 7937 | 10740 |

Go, Postgres:

| Candidate | getById | list 20 areas | insert quake | upsert quake | list recent 200 | tx user+area |
|---|---|---|---|---|---|---|
| sqlc | 104 | 128 | 184 | 214 | 242 | 490 |
| gorm | 110 | 155 | 376 | 409 | 405 | 506 |
| ent | 111 | 145 | 188 | 225 | 314 | 494 |
| bun | 119 | 166 | 192 | 229 | 356 | 500 |

Go, SQLite (mattn/go-sqlite3, cgo):

| Candidate | getById | list 20 areas | insert quake | upsert quake | list recent 200 | tx user+area |
|---|---|---|---|---|---|---|
| sqlc | 7 | 23 | 23 | 36 | 131 | 45 |
| bun | 8 | 26 | 24 | 37 | 151 | 46 |
| ent | 10 | 29 | 25 | 52 | 165 | 50 |
| gorm | 10 | 32 | 32 | 48 | 212 | 58 |

Go, Mongo: all four are the same adapter code, so they measure the same thing: getById 330 to 334, list areas 486 to 493, insert 1078 to 1094, list recent 1991 to 2026, tx 2039 to 2074 (identical within noise). Mongo numbers for the Go ORMs say nothing about the ORMs.

Reading the numbers:
- Postgres and Mongo medians are dominated by the round trip to Docker (Postgres and Mongo containers, each limited to 2 CPUs); SQLite is in process, so library overhead shows. On SQLite, MikroORM list-recent is 4.4x Kysely (1489 vs 338).
- GORM insert/upsert on Postgres is about 2x the other Go libraries (376 vs 184 to 192). S7 says GORM wraps writes in a transaction by default; I did not test `SkipDefaultTransaction`, so the cause is inferred.
- Go vs TS on the same Postgres: sqlc getById 104 vs Kysely 617. This mixes language runtime, driver and event loop; I did not separate them.

Concurrency, p99 in ms at 64 callers (median of 5 runs). First number default pool, second pool 10.

| DB | Candidate | getById p99 | list recent 200 p99 |
|---|---|---|---|
| Postgres TS | Kysely | 10.1 / 10.2 | 26.7 / 25.8 |
| Postgres TS | Drizzle | 10.8 / 10.6 | 24.4 / 24.5 |
| Postgres TS | TypeORM | 15.5 / 14.4 | 31.6 / 31.2 |
| Postgres TS | Prisma 7 | 10.5 / 9.3 | 41.8 / 37.9 |
| Postgres TS | MikroORM | 12.7 / 17.5 | 56.2 / 61.8 |
| Postgres Go | sqlc (pgxpool) | 11.1 / 13.0 | 15.7 / 16.9 |
| Postgres Go | bun | 120.8 / 18.7 | 140.5 / 32.4 |
| Postgres Go | ent | 175.0 / 12.6 | 232.0 / 36.9 |
| Postgres Go | gorm | 190.8 / 16.8 | 172.4 / 37.5 |
| SQLite TS (one connection) | Kysely / TypeORM / Prisma / Drizzle / MikroORM | 2.7 / 1.8 / 8.0 / 4.1 / 6.0 | 8.4 / 15.6 / 22.8 / 13.5 / 42.8 |
| SQLite Go (default / pool 10) | sqlc / bun / ent / gorm | 1.1 / 2.5 / 1.8 / 2.4 (0.9 to 1.2 at pool 10) | 21.6 / 21.3 / 36.8 / 38.5 |
| Mongo TS | Prisma 6.19 | 3.5 / 3.1 | 62.1 / 47.9 |
| Mongo TS | Kysely / Drizzle (same adapter) | 13.8 and 15.0 / 8.4 and 8.2 | 65.7 and 56.6 / 48.0 and 37.5 |
| Mongo TS | TypeORM | 17.4 / 19.6 | 69.9 / 67.7 |
| Mongo TS | MikroORM | 18.7 / 13.3 | 118.2 / 68.9 |
| Mongo Go (same adapter) | 4 candidates | 5.7 to 6.7 / 4.7 to 11.6 | 106 to 121 / 42 to 56 |

Pool size: on Postgres, Go `database/sql` libraries (bun, ent, gorm) default to unlimited connections, so 64 callers opened up to 64 connections to a 2-CPU Postgres; p99 was 120 to 191 ms for get-by-id, and with `SetMaxOpenConns(10)` it fell to 13 to 19 ms. sqlc with `pgxpool` (default max connections is a small number, I did not read it from docs, observed result only) did not show the problem. TS Postgres clients all default to 10 connections in `pg`, so pool 10 changed nothing. Mongo driver default max pool is 100; pool 10 cut p99 of list-recent at 64 callers from 106 to 121 ms to 42 to 56 ms (Go) and from about 57 to 118 ms to 37 to 69 ms (TS).

RSS in MB after warm-up (median of 3):

| Candidate | Postgres | SQLite | Mongo |
|---|---|---|---|
| Kysely | 146 | 130 | 117 |
| TypeORM | 151 | 128 | 234 |
| MikroORM | 172 | 192 | 160 |
| Prisma | 206 | 216 | 140 (v6.19) |
| Drizzle | 281 | 292 | 283 |
| Go (all four) | 29 to 32 | 32 to 34 | 32 |

Drizzle's RSS is about 2x the others on every DB. I did not find the cause. Every TS candidate module imports the code for all three DBs (the bench imports one module per candidate), so these RSS and cold-start numbers include all three drivers; a deployment importing one adapter would be smaller.

Cold start, ms (hyperfine mean, 20 runs; sd 25 to 140):

| Candidate | Postgres | SQLite | Mongo |
|---|---|---|---|
| Kysely | 623 | 586 | 626 |
| TypeORM | 635 | 582 | 640 |
| Prisma | 652 | 612 | 505 |
| MikroORM | 821 | 759 | 794 |
| Drizzle | 1402 | 1267 | 1290 |
| Go (all four) | 51 to 59 | 39 to 44 | 50 to 57 |

### 3.3 DX (metrics 18 to 21)

Added Alert (entity with a relation to WatchArea and a link to Quake) on all 3 DBs. Lines added by hand, files touched, generated lines not counted. The shared interface (6 lines TS, 11 Go) and shared test (12 TS, 19 Go) are extra for every candidate.

| Candidate | Hand-written lines added | Files touched | Generator or schema step |
|---|---|---|---|
| Kysely | 20 (schema type 8, 2 DDL lines, Mongo repo 10) | 4 | none; DDL by hand |
| Drizzle | 24 (2 table defs + repos 14, Mongo repo 10) | 3 | none run; DDL by hand |
| TypeORM | 23 | 3 | synchronize on SQL; raw driver on Mongo |
| MikroORM | 27 | 3 | `schema.create()` |
| Prisma | 49 (3 schema files 45, repo 4) | 4 | `prisma generate` x3 with two CLI versions, `db push` x3 |
| Go GORM | 33 | 1 (+ Mongo adapter 47 lines, shared by all Go) | `AutoMigrate` |
| Go bun | 34 | 1 (+ Mongo 47) | `NewCreateTable` |
| Go sqlc | 52 (two repos 42, SQL 10) | 5 (+ Mongo 47) | `sqlc generate` (+117 generated lines) |
| Go ent | 39 (schema 17, repo 22) | 2 (+ Mongo 47) | `go generate` (+1,283 generated lines in ent/) |

Compile-time wiring: adding `alerts` to `Repos` made every adapter that lacked it fail to compile (TS and Go), so a forgotten adapter cannot ship silently.

Type safety, wrong column name `emial` (exact first lines):
- Kysely: `Argument of type '"emial"' is not assignable to parameter of type 'ReferenceExpression<Schema, "users">'.` Also a wrong table `"userz"` and a wrong value type `42` for `email` fail at compile time.
- Drizzle: `Property 'emial' does not exist on type 'PgTableWithColumns<{ name: "users"; ...`
- MikroORM: `Object literal may only specify known properties, and 'emial' does not exist in type 'FilterQuery<User>[] | RegExp | ...`
- TypeORM: `Object literal may only specify known properties, and 'emial' does not exist in type 'FindOptionsWhere<UserRow>[] | FindOptionsWhere<UserRow>'.`
- Prisma: `'emial' does not exist in type 'UserWhereInput'. Did you mean to write 'email'?`
- ent: `internal/entrepo/entrepo.go:32:40: undefined: user.Emial`
- sqlc: `queries.sql:33:8: column "emial" does not exist` (at `sqlc generate`).
- GORM and bun: compile, fail at runtime (GORM: `no such column: emial`).

### 3.4 Mongo gates (tested)

| Gate | MikroORM | TypeORM | Prisma 6.19 | Raw driver (Kysely/Drizzle/Go) |
|---|---|---|---|---|
| Transactions | works inside `em.transactional()`; suite passes | `dataSource.transaction()` runs the function but does NOT roll back: after a throw, the inserted doc was still there (`results-raw/probe-typeorm-mongo-tx.txt`). Passes only with our own `MongoClient` session passed to every call | `$transaction` works; suite passes | works with `withTransaction` / `WithTransaction` |
| Replica set needed | yes | yes | yes | yes (standalone fails) |
| Migrations | separate package `@mikro-orm/migrations-mongodb` (S4); not run | `synchronize` crashes (3.1); none usable | `db push` only (S2) | none; we create collections and indexes ourselves |
| Relations / populate | `populate: ['user']` returned the loaded user | `relations: { user: true }` returned `userLoaded: false` (no error, relation not loaded) | `include: { user: true }` returned the user | manual second query |
| ID mapping | `_id: ObjectId` + `id: string` virtual (S3); suite sees strings | `_id` ObjectId converted by our adapter | `@map("_id") @db.ObjectId` string ids; `userId` needs `@db.ObjectId` | we convert hex string to ObjectId in the adapter |

The Quake id (USGS string) is the Mongo `_id` as a string in all adapters, so no conversion there.

## 4. Repo health

From `docs/research/repo-health.md` (2026-12-19, not remeasured).

| Repo | Issue first response h (median / p90) | Issue resolution days | PR closure ratio | Releases 12 mo | Absence factor | Scorecard |
|---|---|---|---|---|---|---|
| mikro-orm/mikro-orm | 9.1 / 104.3 | 0.4 / 13.4 | 0.97 | 70 | 1 | 6.5 |
| typeorm/typeorm | 65.7 / 1166.3 | 76.5 / 1999.3 | 0.82 | 9 | 3 | 7.2 |
| prisma/orm | 50.6 / 281.9 | 21.5 / 1851.8 | 0.93 | 44 | 1 (capped sample) | 6.8 |
| drizzle-team/drizzle-orm | 11.2 / 104.2 | 284.6 / 857.2 | 0.47 | 30 | 1 (reviewer note: 2 on branch `beta`) | not scanned |
| kysely-org/kysely | 41.5 / 317.9 | 4.2 / 439.4 | 0.95 | 28 | 1 | 7.2 |
| mongodb/node-mongodb-native | issues disabled | | 0.94 | 15 | 2 | 6.3 |
| sqlc-dev/sqlc | 163.8 / 2918.7 | 97.1 / 952 | 0.94 | 2 | 1 | 4.5 |
| go-gorm/gorm | 177.6 / 1267.4 | 544.5 / 918.6 | 0.30 | 1 | 5 | 4.1 |
| ent/ent | 287.1 / 1956.9 | 32.8 / 421.3 | 0.57 | 1 | 2 | 4.4 |
| uptrace/bun | 216.5 / 1315.8 | 37.9 / 218.6 | 0.81 | 3 | 3 | 4.7 |
| mongodb/mongo-go-driver | issues disabled | | 0.96 | 23 | 3 | 7.5 |

## 5. Data favors

- Switch with fewest DB-specific files: "Data favors MikroORM because one repository file serves all 3 DBs (56 lines) and only the entity files (25 vs 28 lines) and the driver config differ, with no workaround needed in the suite."
- Mongo transactions through an ORM: "Data favors MikroORM, Prisma 6.19 and the raw driver because they roll back; TypeORM `dataSource.transaction()` left the document in the database after a throw."
- Postgres and SQLite speed (TS): "Data favors Kysely because it had the lowest median on 11 of the 12 SQL op/DB cells (the exception is SQLite tx user+area: Drizzle 318, TypeORM 320, Kysely 334; for example 617 us getById on Postgres and 88 us on SQLite), with Drizzle next; MikroORM and Prisma were slowest (1154 and 1002 us getById on Postgres)." The Kysely vs Drizzle gap on Mongo (same adapter) was 12%, so differences under about 15% on Mongo are not distinguishable.
- Speed (Go): "Data favors sqlc on SQL (104 us Postgres getById, 242 us list-recent, 7 us SQLite getById) by 5% to 40% over the next library; GORM insert/upsert is about 2x slower on Postgres." No difference found on Mongo, the code is shared.
- Concurrency (Go, Postgres): "Data favors setting a pool limit because bun, ent and GORM p99 at 64 callers fell from 120 to 191 ms to 13 to 19 ms with `SetMaxOpenConns(10)`." sqlc with pgxpool was not affected.
- Memory and start-up: "Data favors Go because RSS was 29 to 34 MB against 117 to 292 MB in TS and cold start 39 to 59 ms against 505 to 1402 ms." Among TS, Kysely had the lowest RSS (117 to 146) and Drizzle the highest (281 to 292).
- Type safety: "Data favors Kysely, Drizzle, MikroORM, TypeORM, Prisma, ent and sqlc because wrong names fail at compile or generate time; GORM and bun fail at runtime."
- Effort to add an entity: "Data favors MikroORM for fewest files (3, 27 lines for all DBs in one repo file) in TS and GORM/bun (1 file, 33 to 34 lines plus the shared Mongo adapter) in Go; Prisma needed the most TS lines (49) and two CLI versions." No difference found between Kysely and Drizzle beyond line counts (20 vs 24).

## 6. Open questions and limits

- Latency jitter is large for Go and Mongo (per-run medians up to 4x apart); the Docker VM on a laptop is not a quiet server. Use the spread columns in the JSON before trusting gaps under about 15%.
- TS candidates ran interleaved in one process, so they affect each other's GC and event loop slightly; this follows the ts-orm-benchmark method (`orm-methodology.md` S23). Go ran in a separate process.
- Prisma Mongo uses 6.19.3 (Rust engine), Prisma SQL uses 7.10.1 with JS driver adapters; Prisma's Mongo row is not comparable to its SQL rows.
- Cold start and RSS include the code of all three DBs for each TS candidate (one module per candidate). Drizzle's high RSS and cold start were not investigated.
- Not measured: real migration-file workflows (drizzle-kit, Kysely Migrator, Prisma migrate, `@mikro-orm/migrations(-mongodb)`, TypeORM migration:generate), bundle size, GORM `SkipDefaultTransaction`, pgxpool's default size, queries beyond the six ops (joins, pagination, bulk), connection errors and reconnects, long-running leaks.
- Seed data is synthetic (random coordinates), indexes are only the ones in the schemas; benchmarks wrote extra rows (about 1,250 inserts per candidate per run).
- Pool-10 column for TS Postgres equals the library default (10), so it shows no change by design.
- ts-orm-benchmark and Prisma's own benchmark both report per-op medians but not Mongo or SQLite (`orm-methodology.md`); there is no third-party number to compare these Mongo and SQLite results against.

## Reviewer notes (main session, 2026-12-19)

Rerun by the main session after the agent finished:
- TS contract suite: `node --test dist/test/contract.test.js` gave tests 135, pass 135, fail 0.
- Go contract suite: `go test -run TestContract -count=1 .` gave `ok`.
- `mongo-gates.js` (after reseeding Mongo for MikroORM, Prisma, TypeORM): MikroORM populate and Prisma include returned the user; TypeORM `relations: {user: true}` returned `userLoaded: false` with no error. Same as section 3.4.
- `typeorm/probe-mongo-tx.js`: "doc present after thrown transaction: YES - NOT ROLLED BACK". Same as section 3.4.
- Precision fix: the standalone mongod error is about retryable writes ("This MongoDB deployment does not support retryable writes"), which the driver raises before the transaction itself. The conclusion (a replica set is needed) still holds, and the MongoDB docs say transactions need a replica set or sharded cluster, but the quoted error is not the transaction error.
- The mongo-gates probe needs a seeded Mongo (`node dist/bench/main.js seed mongodb mikroorm,prisma,typeorm`) and a standalone mongod on :27018; the README now has both prerequisites in the probe file header only.
