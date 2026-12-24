# Data layer: Prisma 8 rc on SQLite and MongoDB, against Prisma 7, Prisma 6 and MikroORM

Run date 2026-12-20. Measurements only, no final pick (the owner picks). Raw numbers: `results/prisma8-2026-12-20.json`. Sources: `docs/research/sources/prisma8.md` (cited as S1 to S14). Spike code and rerun commands: `spikes/prisma8/README.md`. Extends `docs/research/data-layer-onelib.md` and `data-layer-migrations.md`. Postgres is out of scope.

Owner frame (2026-12-20): about half of the services use SQLite and half MongoDB, one ORM for the whole system, switching a service's DB later is rare. SQLite and Mongo are weighted equally below.

## 1. Question and candidates

Does Prisma 8 (release candidate) give one version for both databases, with good performance, and what does it cost compared with today's options?

| Candidate | Version | SQLite | MongoDB |
|---|---|---|---|
| Prisma 8 rc | CLI `prisma` 8.0.0-rc.45 (npm `latest` and `next`, S1); packages `@prisma/orm-sqlite`, `@prisma/orm-mongo` and platform packages 8.0.0-rc.29 | `@prisma/orm-sqlite`, runs on Node's built-in `node:sqlite` (SQLite 3.53.4) | `@prisma/orm-mongo` on `mongodb` driver 7.10.1 |
| Prisma 7 + 6 | 7.10.1 (SQLite), 6.19.3 (Mongo) | adapter-better-sqlite3, better-sqlite3 13.2.0 | 6.19.3 Rust engine |
| MikroORM | 7.2.16 | `@mikro-orm/sqlite` | `@mikro-orm/mongodb` |

Other versions: Node 24.20.0, TypeScript 7.1.2 (candidates) and 5.9.3 (the Prisma 8 folder), `temporal-polyfill` 1.0.9, MongoDB `mongo:8` (8.3.18), single-node replica set, 2 CPU, 2 GB, container `p8-mongo` on port 56900.

All Mongo runs here used `mongo:8`, because the Prisma 8 scaffold says "Requires MongoDB >= 8.0." (S13). The earlier spikes used `mongo:7`. Numbers here are not comparable with those; compare only ratios inside this run. A team on Mongo 7 would have to upgrade (whether rc.29 refuses a Mongo 7 server was not tried).

## 2. Method

- Same domain and contract suite as `spikes/data-layer`: User, WatchArea, Quake, Alert, 9 contract tests (typed unique-email error, idempotent upsert, relation list, transaction commit, rollback, duplicate email inside a transaction). Code copied to `spikes/prisma8/ts` (harness, MikroORM, Prisma 7 and 6) and written new in `spikes/prisma8/p8` (Prisma 8).
- Latency: 250 warm-up rounds, then 1,000 rounds, 5 runs per DB. Per round the six ops run for every candidate, the start candidate rotates each round, all in one process. Seed: 1,000 users, 5,000 areas, 50,000 quakes. Medians below are the median of the 5 run medians, with the min..max of the run medians in brackets; p95 and p99 are pooled over the 5 runs (5,000 samples).
- Ratios are computed inside each run (candidate median / Prisma 8 median), then the median over the 5 runs.
- 64-caller concurrency: 64 concurrent callers, 3,000 ops, `getById` and `list recent 200`, 3 repeats, one candidate per process, default pool. RSS: after 250 warm-up rounds, median of 3 processes. Cold start: `hyperfine -N`, 3 warm-up, 20 runs, process start to first query to exit.
- Load average (1 minute) in the 10 latency runs: min 10.4, median 20.5, max 74.7; in concurrency runs: median 18.4, max 36.8. The machine was not idle (a Python process held about 180% CPU and a browser about 160% during the run, none started by me). Absolute microseconds are inflated; Mongo `getById` was 2.4 ms in all three candidates. The interleaving keeps ratios inside a run fair. Cold start and RSS were measured per candidate in sequence, not interleaved, so cold start especially carries the load noise (see limits).
- Pragmas: Prisma 8's SQLite default is `journal_mode=delete`, `synchronous=2` (FULL). Prisma 7 and MikroORM in this harness run WAL and `synchronous=1` (NORMAL), all with `foreign_keys=1` (read from live connections). The Prisma 8 candidate sets WAL and NORMAL through its raw SQL lane at open (`probes/pragmas*.mjs` shows the readings). The default-pragma result is in section 3.3.
- Prisma 8 Mongo has no `db.transaction` (S8). The `tx (user+area)` cell for Prisma 8 on Mongo runs a raw driver session (`mongoClient:` option) that writes the two collections directly with BSON `Double` values. It is labelled "raw driver session" everywhere and is not Prisma ORM. The workaround layer wraps only `users.create` and `areas.create` in the session; any other repository call inside `transaction()` would run outside it (the contract tests and the bench `tx` op use only those two).
- Migrations: the 7-step scenario of `data-layer-migrations.md` (plus step 8, a parent-table rebuild) with 1,000 rows per table seeded after step 1, on SQLite and on Mongo. `migrations/run-sqlite.sh`, `run-mongo.sh`.
- Rerun: `spikes/prisma8/README.md`.

## 3. Results

### 3.1 Contract suite and setup (question 1)

| | Prisma 8 rc SQLite | Prisma 8 rc Mongo | Prisma 7 SQLite | Prisma 6 Mongo | MikroORM SQLite | MikroORM Mongo |
|---|---|---|---|---|---|---|
| Contract tests | 9/9 | 6/9 through the ORM; 9/9 only with a raw driver session for transactions | 9/9 | 9/9 | 9/9 | 9/9 |

Errors, exactly (Prisma 8, Mongo, ORM only; the layer's `transaction()` had nothing to call):

- `transaction commits user + area together`: `Error: Prisma 8 Mongo package has no db.transaction` (thrown by my layer; the client has no member `transaction`: `Object.keys(db)` is `orm, query, raw, contract, enums, context, connect, runtime, prepare, close`).
- `transaction rolls back user + area when fn throws`: the `assert.rejects(..., /boom/)` got `Error: Prisma 8 Mongo package has no db.transaction`.
- `duplicate email inside a transaction ...`: caught error was the same message.
- The docs say so (S8, S9). With the driver-session workaround the three pass.

One real failure in my first workaround: `MongoServerError: Document failed validation` (code 121). `db init` on Mongo creates a `$jsonSchema` validator with `additionalProperties: false` and `bsonType: "double"`, and the driver writes whole JS numbers as int32. Any write outside the Prisma ORM (seed script, other service, migration script) has to match the validator, here with `new Double(n)`.

Error shapes differ per DB. SQLite: a `SqlQueryError` with `sqlState: "23505"` and `constraint: "users.email"` (message `UNIQUE constraint failed: users.email`, cause `ERR_SQLITE_ERROR`). Mongo: the raw driver `MongoServerError`, `code: 11000`, `E11000 duplicate key error collection: dl_prisma8.users index: email_1`, not wrapped. One ORM, two error-handling paths.

Setup, per service (SQLite and Mongo are the same shape):

- Files: `prisma.config.ts` (envelope `definePrismaConfig({ orm: ormConfig({ contract, db }) })`), `src/prisma/contract.prisma` (PSL, first line `// use prisma-8`), emitted `contract.json` (16.9 KB SQLite, 15.6 KB Mongo) and `contract.d.ts` (721 lines SQLite, 449 Mongo), `src/prisma/db.ts`, `.env.example`, `tsconfig.json`. No generated client directory, no Rust engine file; the old Prisma 6 Mongo generated client was 19 MB with the engine.
- Commands: `prisma orm init --yes --target @prisma/orm-sqlite|mongodb --authoring psl --skip-install`, `prisma contract emit` (2.0 s), `prisma db init` (dev), or `prisma migration plan` + `prisma db migrate`. The SQLite `init` target worked in this CLI although the skill note says init scaffolds only postgres and mongodb (S11).
- One package version for both DBs in one monorepo: yes. One `package.json` and one `node_modules` (501 MB, 319 packages, includes the CLI's Postgres and MySQL packages) served `@prisma/orm-sqlite` and `@prisma/orm-mongo` at rc.29 and the CLI at rc.45. The CLI number and the package number differ (S1, S2). The quickstart warns that two applications on different releases can get two copies of the peer packages under npm workspaces (S11).
- Required capabilities: a SQLite contract needs a `capabilities { +sqlite3_38 +sqliteDriver }` block, else `emit` refuses. `+sqlite3_39` failed: `PSL_UNRESOLVED_REFERENCE: Cannot find mixin "sqlite3_39"; the mixins this schema's source supplies are sqlite3_38 and sqliteDriver`. Mongo has no such block.
- Shared code between a SQLite service and a Mongo service, measured with `difflib` on my spike files: the two PSL contracts share 28 of 40 to 44 non-blank lines; the differences are `ObjectId @id @map("_id")` vs `String @id`, `@map("created_at")` snake-case columns vs none, the capabilities block. The two repository files (`repos()`) share 17 of 27 and 29 lines. Not shared: `db.orm.User` (model name, unbound namespace) vs `db.orm.users` (collection name); filter form `where((x) => x.time.gte(since))` vs `MongoFieldFilter.gte("time", since)` from `@prisma/orm-mongo/query-ast/execution`; ids are `string` on SQLite and `ObjectId` objects on Mongo (my layer calls `String(r.id)`); `db.transaction` exists only on SQLite; no `db.sql`, no `.aggregate`/`.groupBy` on Mongo (S8). Switching a service's DB means re-authoring the contract and the repository code, as the skill says (S9). This is the same finding as MikroORM's two entity sets, with less shared model code than MikroORM's single repository API gave.
- Type safety: with all `as never` casts removed from the Mongo repository code, `tsc` reported 0 errors (I had added 15 defensively; the SQLite file needs 0). Eight probes of wrong code all failed to compile on both targets: unknown field in `where`, reading a field not selected, wrong value type, unknown model or collection (`TS2769`, `TS2339`). Mongo range filters use string field names (`MongoFieldFilter.gte("time", ...)`), so those two are not checked by the compiler.

### 3.2 Speed (question 2)

Cells: median µs (min..max of the 5 run medians); p95; p99. Load average during these runs 10 to 75, see section 2.

SQLite:

| candidate | getById | list 20 | insert | upsert | list recent 200 | tx (user+area) |
|---|---|---|---|---|---|---|
| Prisma 8 rc (node:sqlite) | 505 (319..571); 1669; 5382 | 732 (489..880); 3083; 9371 | 880 (570..1020); 3459; 14233 | 1069 (671..1291); 4575; 18190 | 3396 (2790..4443); 13141; 50962 | 3148 (2227..4356); 13941; 55225 |
| Prisma 7.10.1 (better-sqlite3) | 515 (343..575); 1683; 5124 | 564 (334..622); 1867; 5403 | 696 (422..801); 2909; 11813 | 864 (557..1006); 3643; 13685 | 1241 (1012..1420); 4056; 13789 | 1702 (1200..2159); 7173; 25875 |
| MikroORM 7.2.16 | 800 (568..893); 2692; 8271 | 1034 (688..1203); 3630; 9624 | 822 (541..914); 3318; 13061 | 832 (525..956); 3401; 12674 | 3650 (2885..4869); 12599; 38451 | 1557 (1110..2013); 6852; 23153 |

Ratio inside the same run, candidate median / Prisma 8 rc median (median over 5 runs; min..max). Below 1.00 means faster than Prisma 8.

| candidate / Prisma 8 rc | getById | list 20 | insert | upsert | list recent 200 | tx (user+area) |
|---|---|---|---|---|---|---|
| Prisma 7.10.1 | 1.02 (1.01..1.08) | 0.71 (0.68..0.77) | 0.78 (0.74..0.79) | 0.82 (0.78..0.85) | 0.36 (0.32..0.37) | 0.54 (0.50..0.54) |
| MikroORM 7.2.16 | 1.58 (1.56..1.78) | 1.40 (1.37..1.41) | 0.93 (0.90..0.95) | 0.78 (0.74..0.79) | 1.06 (1.03..1.10) | 0.49 (0.46..0.50) |

Mongo:

| candidate | getById | list 20 | insert | upsert | list recent 200 | tx (user+area) |
|---|---|---|---|---|---|---|
| Prisma 8 rc (tx = raw driver session) | 2393 (2097..2663); 8431; 20728 | 2877 (2541..3186); 10106; 28357 | 4250 (3774..4776); 14000; 30567 | 4614 (4095..5023); 14442; 30724 | 9212 (8221..10211); 29730; 66167 | 7921 (6750..9134); 25879; 67518 |
| Prisma 6.19.3 (Rust engine) | 2560 (2278..2916); 12747; 36298 | 3290 (2938..3674); 14732; 39115 | 7403 (6532..8593); 28129; 70540 | 9782 (8300..11717); 36169; 86544 | 8243 (7668..9500); 30113; 72884 | 13166 (11235..15262); 55230; 145088 |
| MikroORM 7.2.16 | 2453 (2124..2648); 8646; 23432 | 3102 (2716..3530); 10833; 24017 | 4327 (3819..4801); 13421; 31271 | 4158 (3904..4786); 13358; 29501 | 8485 (7533..9737); 26126; 61300 | 9643 (8412..10810); 30804; 70759 |

| candidate / Prisma 8 rc | getById | list 20 | insert | upsert | list recent 200 | tx (user+area) |
|---|---|---|---|---|---|---|
| Prisma 6.19.3 | 1.09 (1.06..1.11) | 1.16 (1.13..1.18) | 1.74 (1.70..1.80) | 2.10 (2.03..2.33) | 0.93 (0.88..0.95) | 1.66 (1.56..1.77) |
| MikroORM 7.2.16 | 1.01 (0.99..1.03) | 1.09 (1.07..1.13) | 1.01 (1.01..1.03) | 0.95 (0.89..0.95) | 0.95 (0.92..0.98) | 1.22 (1.18..1.28) |

64 callers, RSS and cold start (not interleaved; load 9 to 37 during concurrency runs). RSS and cold start: every candidate's process loads both database stacks (each candidate's `index.ts` imports its SQLite and Mongo modules at the top: both `@prisma/orm-*/runtime` packages for Prisma 8, both generated clients for Prisma 7 and 6, both drivers for MikroORM), so these two columns are not what a SQLite-only or Mongo-only service costs; a rerun that loads only one stack was not done.

SQLite:

| candidate | getById p50 / p99 (ms), ops/s | list recent 200 p50 / p99 (ms), ops/s | RSS MB | cold start ms |
|---|---|---|---|---|
| Prisma 8 rc (node:sqlite) | 7.9 / 33 (p99 range 22..42), 6222 | 279 / 577 (range 308..1252), 219 | 314 | 3509 |
| Prisma 7.10.1 (better-sqlite3) | 7.6 / 26 (p99 range 24..75), 6839 | 60 / 235 (range 199..257), 813 | 214 | 765 |
| MikroORM 7.2.16 | 10.0 / 49 (p99 range 32..74), 4596 | 130 / 299 (range 201..718), 425 | 189 | 1134 |

Mongo:

| candidate | getById p50 / p99 (ms), ops/s | list recent 200 p50 / p99 (ms), ops/s | RSS MB | cold start ms |
|---|---|---|---|---|
| Prisma 8 rc (tx = raw driver session) | 57.4 / 183 (p99 range 172..224), 972 | 464 / 1444 (range 1322..4040), 126 | 362 | 2140 |
| Prisma 6.19.3 (Rust engine) | 9.0 / 28 (p99 range 17..98), 6158 | 255 / 724 (range 631..961), 240 | 138 | 634 |
| MikroORM 7.2.16 | 55.6 / 219 (p99 range 106..399), 963 | 388 / 1063 (range 1032..1133), 147 | 155 | 893 |

What limits it, with the evidence I have:

- Prisma 8 `list recent 200` on SQLite costs 3.4 ms against 0.34 ms for the same query on raw `node:sqlite`. A one-process probe (`ts/probes/p8-listrecent.mjs`, load about 49, one run) gave: ORM 200 rows 3,362 µs; ORM 200 rows `select('id')` 2,527 µs; ORM `limit(1)` 183 µs; `getById` 106 µs. The cost scales with rows returned (about 16 µs per row) and does not drop much when only `id` is selected, so it is per-row result handling in the ORM, not SQLite or the number of columns. Cause not traced into the source (inferred).
- Prisma 8 on SQLite with default pragmas (journal delete, synchronous FULL) writes much slower: median µs insert 2,546, upsert 2,892, tx 5,500 against Prisma 7's 727, 932, 1,915 in the same runs (3 runs, load 29 to 45). With WAL and NORMAL set the gap is 1.2 to 1.3 times (insert 880 vs 696). The runtime has no pragma option (S14 type file); I set them through `db.raw.sql`.
- Importing `@prisma/orm-sqlite/runtime` alone takes a median 1,411 ms wall (1,208 ms CPU) in a fresh Node process, `@prisma/orm-mongo/runtime` 1,480 ms, bare Node 82 ms (hyperfine, 10 runs, load 25 to 45). That is most of the cold start (3.5 s SQLite, 2.1 s Mongo). Load inflates it: the earlier one-library spike (load 22 to 29) measured Prisma 7 at 1,512 ms and MikroORM at 3,743 ms on SQLite, against 765 and 1,134 ms here, so cold start varies by a factor of 2 to 3 between runs and only Prisma 8 loading roughly 1.4 s of runtime code is a repeatable observation.
- Prisma 8 Mongo `getById` at 64 callers: 57 ms p50, same as MikroORM (56 ms) and 6 times slower than Prisma 6 (9 ms). The earlier spike (`data-layer.md`, mongo:7, lower load) showed the same direction: p99 at 64 callers 3.5 ms for Prisma 6.19 against 18.7 ms for MikroORM. The two JavaScript-driver candidates are equal here, which points at the Node `mongodb` driver path under 64 callers rather than at either ORM (inferred, not isolated).
- The Mongo container had 2 CPUs and Mongo itself showed 47% CPU in one `docker stats` sample while seeding; single-op Mongo latencies (2.4 ms for `getById`) are dominated by the loaded host, not by the ORM.

### 3.3 Migrations on Prisma 8 (question 3)

Same 7 steps, 1,000 rows per table, `migration plan` then `db migrate`, run non-interactively. Logs: `spikes/prisma8/migrations/out-sqlite.log`, `out-mongo.log`.

| Step | SQLite | MongoDB |
|---|---|---|
| 1 initial | auto: 8 ops (4 tables, 4 indexes), `db migrate` signs the contract | auto: 9 ops (4 collections with `$jsonSchema` validators, 5 indexes, unique `email_1`) |
| 2 add nullable column | auto: `ALTER TABLE quakes ADD COLUMN depth_km REAL`; 1,000 rows kept | auto: validator update only (`added: depthKm`), no document rewritten |
| 3 rename column | auto, but only with a flag. Without it: `CLI.CONSENT_REQUIRED ... Recreate table watch_areas would lose the values of field "WatchArea.name"`, exit 2. My first flag `--rename WatchArea.name:label` failed: `MIGRATION.STATEMENT_UNRESOLVED ... The destination contract has no model "label"`. `--rename WatchArea.name:WatchArea.label` produced `ALTER TABLE ... RENAME COLUMN "name" TO "label"`; checksum of the data unchanged | auto with the same flag: `updateMany({"name":{"$exists":true}}, {"$rename":{"name":"label"}})` plus validator update; documents carry `label`, count 1,000 |
| 4 NOT NULL default | auto: "Recreate table alerts" (create `_prisma_new_alerts`, drop, rename, recreate index); `sent_at` default `strftime('%Y-%m-%dT%H:%M:%fZ','now')`; an insert without `sent_at` got `2026-12-20T02:58:54.328Z`; checksum kept; FK check 0 | no change planned (`@onCreate(now())` is application side; Mongo has no column default). An insert of an alert without `sentAt` is rejected by the validator: code 121 |
| 5 drop column (parent of alerts) | auto with `--delete WatchArea.minMagnitude` (without it: `CLI.CONSENT_REQUIRED`); `ALTER TABLE ... DROP COLUMN "min_magnitude"`; counts 1,000; FK check 0 | auto with the same flag: `$unset` on every document plus validator update; counts 1,000 |
| 6 roll back step 5 | no down file. `migration plan --to <step-5-dir>^ --name rollback` writes a forward migration "Recreate table watch_areas" and warns `Field "WatchArea.minMagnitude" gets the temporary value 0 where existing data has none`. A plain `db migrate` said `Already up to date`; `db migrate --to <step-5-dir>^` applied it. The column is back but every value is 0 (the seeded 4.5 is gone). Step 5 can be applied again | same: "Fill field minMagnitude ... where it is missing or null" (`$toDouble 0`) plus validator; applied with `db migrate --to <dir>^`; every document has `minMagnitude: 0` |
| 7 rerun | no-op: `Already up to date` | no-op |
| 8 (extra) parent rebuild | auto: "Recreate table watch_areas" with `radius_km REAL DEFAULT 50`; counts 1,000, FK check 0, data checksum kept. A `MIGRATION.PLAN_ORIGIN_FORKS` warning appeared because of the rollback edge | not possible: `PSL_UNSUPPORTED_FIELD_ATTRIBUTE: Field "WatchArea.radiusKm" uses unsupported attribute "@default"` (S4) |

- Hand-written lines for the steps that ran: 0 in both DBs. Every step needed only a flag (`--rename`, `--delete`, `--to`) and the contract edit.
- Data survival: row and document counts stayed 1,000 per collection after every step on both DBs; FK check 0 after every SQLite step; the dropped column's values are gone by design (step 5) and are not restored by the rollback (step 6).
- Rollback support: no down migration; a rollback is a forward plan to an earlier contract (S12). It restores the schema, not the data.
- Order matters: with the contract of step N+1 on disk while step N is unplanned, `db migrate` stops with `MIGRATION.PATH_UNREACHABLE ... No migration edge connects ... migrate replays existing edges — it never invents one`.
- Mongo: after the rename and the drop, an update of an old seeded document passed the validator (`updateOne ... $set lat Double(1)` matched 1, no error, at every step). The migration rewrote the documents first (`bypassDocumentValidation: true` in the generated `updateMany`), then replaced the validator. Documents seeded by another tool need BSON doubles, or later validator changes fail (S6: the apply stops with `MIGRATION.PRECHECK_FAILED` while a document does not fit).
- My Mongo `check.js` probe for the unique index (insert a document with the same email) reports `Document failed validation` because the probe document lacks `createdAt`; it does not test the index. The unique index `email_1(unique)` is listed by the check and the contract test passes.

### 3.4 Upgrade cost (question 4)

Prisma 6 Mongo schema `ts/prisma/mongodb.prisma` (uses `@default(auto())`, `@db.ObjectId`, `@@map`, `@@index`), database `p8_up6` seeded with 1,000 documents per collection through the Prisma 6.19.3 client.

1. `prisma6Schema('prisma/schema.prisma')` as the contract source (`@prisma/orm-mongo/config`, S10), `prisma contract emit`: fails.
   `PSL.PRISMA6_MONGO_ID_NOT_OBJECTID prisma/schema.prisma:38:18 Field "Quake.id" is the model's @id, but it is not a required ObjectId stored as "_id". Prisma 8 identifies a MongoDB document by an ObjectId "_id"; declare the id as id String @id @default(auto()) @map("_id") @db.ObjectId.` The `Quake` model keys on the USGS string id. So the existing schema does not run unchanged.
2. The same schema without the `Quake` model: `contract emit` passes (so `@default(auto())`, `@db.ObjectId`, `@@map`, `@@index` are accepted by the reader); `db sign` on the Prisma 6 database signs it ("no contract signature before"); `db verify` passes (full, tolerant); Prisma 8 ORM queries read the existing documents (`users.where({email})`, `watch_areas.where({userId})`, `.include("user")`, count 1,000) with no data change. Steps: 5 (install packages, edit config to `prisma6Schema`, emit, sign, verify). Prisma 6 keeps owning the database (S10).
3. Hand-rewritten Prisma 8 PSL contract (my `svc-mongo` contract, `String @id @map("_id")` Quake) on the same database: `db sign` fails (`MIGRATION.SIGN_SPACES_NOT_SIGNED`: 9 issues: index names `users_email_key` vs `email_1`, missing validators). `db update` plans 14 operations (drop and recreate 5 indexes, add 4 validators), applies them, then `db verify` passes. Data counts 1,000 each, unchanged. Steps: 6 (write contract, emit, sign fails, dry-run, update, verify).
4. SQLite has no Prisma 7 reader (S10: "MySQL, MariaDB and SQLite have none"). The Prisma 7 `sqlite.prisma` becomes a Prisma 8 contract with 11 changed lines (drop `generator` and `datasource`, add the `capabilities` block, add `// use prisma-8`; the other lines I dropped are the Quake to Alert relation, which the migration scenario's schema has no foreign key for). On the bench file created by Prisma 7 `db push`, `db sign` fails: `mismatch: database/alerts/column:sent_at. The database column is "datetime", which no data type in the configured stack declares`, and `db update --dry-run` plans 12 operations including three "Recreate table" steps that ask for `--delete alerts.sent_at`, `--delete quakes.time`, `--delete users.created_at`. I did not search for a contract type that keeps the `datetime` column, so a Prisma 7 SQLite database is not a no-op upgrade in the form tested.
5. Prisma 8 ORM does not read the Prisma 6 and 7 query API (`findMany`, `$transaction`): application code is rewritten (`db.orm.users.where({...}).all()`, `.limit()` instead of `take`). Not counted in steps above.

### 3.5 Stability (question 5)

- Release line: `v8.0.0-rc.1` on 2026-08-07 to `v8.0.0-rc.29` on 2026-12-17 on GitHub, 29 release candidates (rc.1 to rc.29) in 132 days (S2, S3). The npm CLI is at rc.45 on 2026-12-17 (S1), because the CLI package is versioned on its own.
- Bullets under `## Breaking changes` per GitHub release (script over `gh api repos/prisma/orm/releases`): rc.20 7; rc.21 11; rc.22 7; rc.23 7; rc.24 11; rc.25 31; rc.26 27; rc.27 1; rc.28 0 (its release notes have no `## Breaking changes` section, only `## Fixes`); rc.29 15. Between rc.20 and rc.29 (rc.21 to rc.29, 9 releases): 110 breaking-change entries, 31 of them mention MongoDB. Counting rule: bullets that start with `- **` inside the section. Entries are of every size (a renamed API, a storage-hash change for every SQLite and Mongo contract in rc.29). These release notes also list extension-author entries; those are not removed from the count.
- Official statement about GA: no calendar date found. `CONTRIBUTING.md` (S7): "Prisma 8 ships as a release candidate (`8.0.0-rc.N`), and `8.0.0` final is expected within four to eight weeks." That sentence was added 2026-09-11 (commit `121f9db2...`); eight weeks after it was 2026-11-06, and it is 2026-12-20 now. rc.29 says: "This release makes the last changes to names, files and output before 8.0 fixes them." (S2). The rc.26 release notes say "Release 8.0 is published as `8.0.1`." Prisma 7 is maintained for 18 months after 8.0.0 final (S7).
- Repo health, from `repo-health.md` as cited in `data-layer-migrations.md`: prisma/orm 44 releases in 12 months, PR closure 0.93; mikro-orm 70 releases, 0.97. Not remeasured.

## 4. Repo health and per-database comparison

Repo health: see the last bullet of 3.5 (numbers cited from `repo-health.md`, not remeasured).

Higher "x" means the first named candidate is slower. Speed is the ratio table of 3.2.

SQLite:

| | Prisma 8 rc | Prisma 7.10.1 | MikroORM 7.2.16 |
|---|---|---|---|
| Contract suite | 9/9 | 9/9 | 9/9 |
| getById / list 20 | 505 / 732 µs | 515 / 564 µs | 800 / 1,034 µs |
| insert / upsert | 880 / 1,069 µs | 696 / 864 µs | 822 / 832 µs |
| list recent 200 / tx | 3,396 / 3,148 µs | 1,241 / 1,702 µs | 3,650 / 1,557 µs |
| 64 callers list recent 200 p50 | 279 ms | 60 ms | 130 ms |
| RSS / cold start | 314 MB / 3.5 s | 214 MB / 0.77 s | 189 MB / 1.13 s |
| Migrations steps 1 to 5 | auto, 0 hand lines, flags for rename and drop | auto, but rename generated DROP+ADD and failed on 1,000 rows (earlier spike) | auto, 0 flags, 0 hand lines (earlier spike) |
| Down migration | forward plan to an earlier contract | none | auto `down()` (one line fixed on seeded data) |

Mongo:

| | Prisma 8 rc | Prisma 6.19.3 | MikroORM 7.2.16 |
|---|---|---|---|
| Contract suite | 6/9 ORM only; 9/9 with raw driver session | 9/9 | 9/9 |
| getById / list 20 | 2,393 / 2,877 µs | 2,560 / 3,290 µs | 2,453 / 3,102 µs |
| insert / upsert | 4,250 / 4,614 µs | 7,403 / 9,782 µs | 4,327 / 4,158 µs |
| list recent 200 / tx | 9,212 / 7,921 (raw driver session) µs | 8,243 / 13,166 µs | 8,485 / 9,643 µs |
| 64 callers getById p50 | 57.4 ms | 9.0 ms | 55.6 ms |
| RSS / cold start | 362 MB / 2.1 s | 138 MB / 0.63 s | 155 MB / 0.89 s |
| Migrations | auto incl. validators and `$rename`; no `@default` | `db push` only; no document changes; no migrate | hand-written Mongo migrations (earlier spike) |
| Needs | Mongo 8+, replica set only for transactions (none wrapped) | Mongo any supported | Mongo, session passed by hand |

Combined picture across both databases (one line each, SQLite and Mongo weighted equally):

- Prisma 8 rc: one package family for both DBs and the most auto-generated migrations of the three (0 hand lines on both DBs, with flags), but 6 of 9 contract tests on Mongo through the ORM (no transactions), 1.2 to 2.8 times slower than Prisma 7 on SQLite except `getById`, at parity or better than Prisma 6 on Mongo except 64-caller reads and RSS, the highest RSS (314 and 362 MB) and cold start (3.5 s and 2.1 s) of the three (both stacks loaded in every process), and 110 breaking-change entries in the last 9 release candidates.
- Prisma 7 + 6: two majors for the two DBs, 9/9 on both, fastest on SQLite reads and on Mongo 64-caller reads, 1.7 to 2.1 times slower than Prisma 8 on Mongo writes, lowest cold start on both DBs, lowest RSS on Mongo and second lowest on SQLite, no migrate on Mongo.
- MikroORM 7.2.16: one version for both DBs, 9/9 on both including transactions, in the middle on speed (on SQLite faster than Prisma 7 on upsert (832 vs 864 µs) and the transaction (1,557 vs 1,702 µs), 1.18 times slower on insert (822 vs 696 µs), slower on `getById` and `list 20`, 2.9 times slower on list recent 200), mid-range RSS (189 and 155 MB) and cold start (1.1 and 0.9 s) (both stacks loaded in every process), migrations generated on SQLite and hand-written on Mongo (earlier spike).

## 5. Data favors

- One version for both DBs: "Data favors MikroORM 7.2.16 and Prisma 8 rc because both ran SQLite and Mongo from one install (one `node_modules`, one version family); only MikroORM passed all 9 contract tests on both." Prisma 8's Mongo package has no `db.transaction` (S8) and failed 3 of 9.
- SQLite speed: "Data favors Prisma 7.10.1 on list 20, list recent 200 and insert, because its median was 0.71, 0.36 and 0.78 times Prisma 8's in the same runs, and ties Prisma 8 on getById (1.02)." "Data favors MikroORM on upsert and the transaction, because its median was 0.78 and 0.49 times Prisma 8's (Prisma 7: 0.82 and 0.54)." Against Prisma 7 directly, MikroORM was faster on upsert and the transaction and 1.18 times slower on insert. MikroORM was 1.58 and 1.40 times Prisma 8 on getById and list 20 and 1.06 on list recent 200.
- SQLite with Prisma 8 defaults: "With its default pragmas (journal delete, synchronous FULL) Prisma 8 inserts were 3.5 times slower than Prisma 7 (2,546 vs 727 µs), and 1.26 times slower with WAL and NORMAL set (880 vs 696 µs); the runtime has no pragma option, so I set them through raw SQL."
- Mongo speed: "Data favors Prisma 8 rc and MikroORM over Prisma 6.19.3 on writes: Prisma 6 was 1.74 times (insert) and 2.10 times (upsert) slower than Prisma 8; reads are within 1.09 to 1.16 of each other and list recent 200 is 0.93 for Prisma 6." On 64 callers `getById`, Prisma 6 was 6 times faster (p50 9.0 vs 57 ms), Prisma 8 equal to MikroORM.
- Memory and start: "Data favors Prisma 6.19.3 on Mongo (RSS 138 MB, cold start 0.63 s) and Prisma 7.10.1 on SQLite (214 MB, 0.77 s); Prisma 8 rc used 314 and 362 MB and 3.5 and 2.1 s." Cold start was measured under load and not interleaved.
- Type safety and shared code: "No difference found in type safety between SQLite and Mongo targets: the 8 wrong-code probes failed to compile on both; the Mongo range filter uses string field names." For shared code: "Data favors MikroORM because its one repository API ran both DBs unchanged; Prisma 8 shared 28 of about 42 contract lines and 17 of about 28 repository lines."
- Migrations: "Data favors Prisma 8 rc and MikroORM over Prisma 7 on SQLite: Prisma 8 and MikroORM generated steps 1 to 5 and the parent rebuild with 0 hand-written lines and kept 1,000 rows; Prisma 8 needs `--rename WatchArea.name:WatchArea.label` and `--delete` flags, MikroORM none." On Mongo: "Data favors Prisma 8 rc because it is the only candidate that generated the rename (`$rename`), the drop (`$unset`) and the validator updates." Rollback: Prisma 8 restores the shape and fills 0; the original values are lost, on both DBs.
- Upgrade: "`prisma6Schema()` refused the `Quake` model because its id is a string; the other models ran unchanged against the existing data (5 steps, data untouched). A Prisma 7 SQLite database was not a no-op: `db sign` refused the `datetime` columns."
- Stability: "Data favors Prisma 7 and 6 (released) and MikroORM (released) over Prisma 8 rc because Prisma 8 listed 110 breaking-change entries in rc.21 to rc.29 and no GA date was found (S7: 'within four to eight weeks' from 2026-09-11)."

## 6. Open questions and limits

- The machine was loaded (1-minute load 10 to 75 in latency runs; another process held CPU). Ratios inside a run are the evidence; absolute µs and cold start are not.
- Cold start and RSS were measured one candidate after another, not interleaved, with both database stacks loaded in every candidate's process. Prisma 8's cold start is mostly the 1.4 s import of its runtime package; not isolated further.
- Prisma 8's cost on `list recent 200` is per row; I did not read the source to find where. One probe run, load 49.
- The Mongo transaction cell for Prisma 8 is a raw driver session; it measures the driver, not Prisma. Prisma 8 could add `db.transaction` before 8.0 (the skill lists it as a gap to file).
- Whether rc.29 refuses a Mongo 7 server was not tried (the scaffold says Mongo >= 8.0).
- Not tried: a SQLite contract type that keeps Prisma 7's `datetime` columns (so the SQLite upgrade cost may be lower), Prisma 8's TypeScript contract builder (`contract.ts`), prepared statements (`db.prepare`), the Prisma 8 cache middleware, `contract infer` (SQLite and Mongo: refused per S11), the 8.0 GA package numbering (`8.0.1`).
- The default-pragma comparison is 3 runs under higher load (29 to 45), not 5.
- Migrations used 1,000 rows only, one connection, no concurrent migrators. Mongo migrations ran without a transaction wrapper being verified (the docs say operations that ran before a failed validator check stay applied; not tested).
- The step-3 flag syntax: the first try with `--rename WatchArea.name:label` failed; this is recorded as an error, and the cost of finding the right syntax was one failed run (the error text names the right form).
- The Prisma 8 spike compares the CLI rc.45 with packages at rc.29; if the CLI moves to a newer toolchain the packages would change too.
- Containers: `p8-mongo` is removed at the end of the run.

## Reviewer notes (main session, 2026-12-20)

- Mongo transactions rechecked in the installed packages (`@prisma/orm-mongo` 8.0.0-rc.29). The package has many `Transaction*` types (activity and middleware events), but no user API: Prisma's bundled skill file (`skills/prisma-8/...`) says "`@prisma/orm-mongo/runtime` does not expose `db.transaction(...)`. Multi-document atomicity is not yet wrapped in the Prisma 8 Mongo package." `@prisma/orm-sqlite` does declare `transaction<R>(fn: (tx: SqliteTransactionContext...) => PromiseLike<R>)`. Confirms finding 1.
