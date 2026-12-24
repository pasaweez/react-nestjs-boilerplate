# MikroORM on SQLite: where the time goes and whether its faster paths close the gap

Date: 2026-12-19. Sources: `docs/research/sources/mikroorm-perf.md` (numbered [S1] to [S12] below). Results: `results/mikroorm-perf-2026-12-19.json`. Spike: `spikes/mikroorm-perf/`.

## 1. Question and candidates

The owner uses SQLite as the daily database, likes MikroORM's one-codebase switch to MongoDB, and is worried by its SQLite latency (data-layer spike, 2026-12-19: getById 321 us vs Kysely 88 us; list recent 200 rows 1,489 us vs 338 us). (a) Where does MikroORM's time go? (b) Do MikroORM's own faster paths close the gap?

Versions (all equal to `npm view` latest on 2026-12-19): @mikro-orm/core, sql, sqlite, mongodb 7.2.16; kysely 0.29.10; better-sqlite3 13.2.0; Node v24.20.0. `@mikro-orm/sqlite` itself depends on kysely 0.29.10 and better-sqlite3 13.2.0 and builds its connection on Kysely's `SqliteDialect` [S3]: MikroORM and the Kysely candidate use the same driver and the same Kysely.

Variants (names as in the JSON):

| Variant | What it is |
|---|---|
| mo-default | `em.fork().findOne / find`, writes with `persist().flush()`, `em.upsert`, `fork().transactional` (copy of the data-layer spike) |
| mo-noidmap | reads with `disableIdentityMap: true` [S4]; writes as default |
| mo-noidmap-nofork | same, on the global `em` (no `fork()` per call) [S11] |
| mo-fields-native | reads with `disableIdentityMap` plus partial loading `fields` [S5]; inserts and the tx use native `em.insert` [S6] |
| mo-qb | `em.createQueryBuilder(E).select('*')...execute('all'/'get')` raw rows, `insert().execute('run')`, `insert().onConflict('id').merge()` [S7] |
| mo-kysely | `em.getKysely()` with no options, instance made once; tx uses `tem.getKysely()` inside `transactional` [S1] |
| mo-kysely-percall | same, `em.getKysely()` called on every operation |
| mo-kysely-plugin | `em.getKysely({ tableNamingStrategy: 'entity', columnNamingStrategy: 'property', processOnCreateHooks, processOnUpdateHooks, convertValues: true })` [S1] |
| kysely | plain Kysely on its own better-sqlite3 handle (baseline) |

MikroORM 7.2.16 has no `lean` option on `em.find`: a search of `EntityManager.js`, the driver typings and the config typings found none [S6]. The documented ways to skip work are `disableIdentityMap`, `fields`, native `insert`/`upsert`, the QueryBuilder and `getKysely()`.

## 2. Method

- Same schema and seed as the data-layer spike: 1,000 users, 5,000 areas (250 users x 20), 50,000 quakes; deterministic ids (mulberry32 seeds 42 and 7). Schema DDL is MikroORM's own `schema.getCreateSchemaSQL()` output, rows inserted with plain better-sqlite3 (dates as epoch ms, as MikroORM stores them). One SQLite file per variant, each a copy of the same seed. Pragmas on every handle: WAL, `synchronous = NORMAL`, `foreign_keys = ON` (read back and stored in the JSON). One connection per variant.
- Six ops, same arguments for every variant in a round: getById, list 20 areas by user, insert quake, upsert quake, list recent 200 quakes (last 24 h, mag >= 2.5; 3,475 candidate rows), tx user+area.
- All 9 variants in ONE process. 250 warm-up rounds, then 1,000 measured rounds, 5 runs (5 fresh processes, fresh DB copies). Median of the 5 run medians; the spread is min..max of the run medians; p95/p99 pooled over the 5,000 samples.
- Order: the first pass rotated the start variant each round (as the data-layer spike did). That pass was order-biased: the variant that always runs right after a heavy ORM variant paid for its garbage (mo-kysely read 109 us getById, 1.7x plain Kysely, while the identical-code mo-kysely-percall read 67 us). It is kept as `results/mikroorm-perf-2026-12-19-rotated-order.json` and not used. The final pass shuffles the variant order (seeded) for every op of every round; with that, the two identical-code variants agree (62 vs 64 us).
- Correctness gate before measuring (`src/verify.mjs`, `results/verify.json` inside the spike): for all 9 variants getById, a missing id, list areas and list recent return identical JSON to plain Kysely; the stored row after insert, upsert and tx commit is identical (same column type and value); a tx that throws leaves no row. All 9 passed, 0 errors.
- Machine: Apple M3, shared with other agents. Load average (1 min) before and after each run: run 1 13.1 to 11.6, run 2 11.6 to 9.2, run 3 9.4 to 14.6, run 4 14.7 to 13.3, run 5 12.5 to 9.3; the first, discarded pass ran at 26 to 30. The numbers are relative: interleaving in one process keeps the variants comparable, absolute microseconds are not comparable with other runs. Per-run medians differ by 10% to 35% (see spread).
- Rerun: `sh spikes/mikroorm-perf/run-all.sh` (about 4 minutes).

## 3. Results

### 3.1 Latency, median us (spread of 5 run medians), SQLite, random order

| Variant | getById | list 20 areas | insert quake | upsert quake | list recent 200 | tx user+area |
|---|---|---|---|---|---|---|
| mo-default | 206 (198..279) | 338 (305..453) | 303 (290..402) | 262 (254..361) | 1,668 (1,568..2,050) | 579 (553..730) |
| mo-noidmap | 198 (191..283) | 337 (311..456) | 301 (289..426) | 259 (255..345) | 1,681 (1,558..2,085) | 566 (545..734) |
| mo-noidmap-nofork | 211 (191..292) | 332 (314..474) | 306 (288..403) | 264 (258..358) | 1,686 (1,556..2,057) | 584 (556..744) |
| mo-fields-native | 296 (293..402) | 495 (476..674) | 188 (185..249) | 257 (251..348) | 2,173 (2,069..2,633) | 458 (447..597) |
| mo-qb | 122 (119..160) | 140 (133..195) | 167 (165..213) | 216 (208..275) | 573 (563..731) | 435 (420..548) |
| mo-kysely | 62 (58..77) | 96 (89..124) | 128 (123..156) | 165 (160..204) | 328 (313..397) | 328 (317..415) |
| mo-kysely-percall | 64 (61..81) | 96 (91..127) | 130 (125..159) | 166 (160..212) | 332 (318..401) | 331 (321..427) |
| mo-kysely-plugin | 125 (112..146) | 240 (226..294) | 170 (165..214) | 226 (211..283) | 776 (743..889) | 426 (415..532) |
| kysely (baseline) | 62 (57..79) | 95 (87..128) | 129 (123..158) | 165 (155..207) | 328 (306..404) | 289 (274..349) |

Ratio to plain Kysely (median / median):

| Variant | getById | list 20 | insert | upsert | list 200 | tx |
|---|---|---|---|---|---|---|
| mo-default | 3.33 | 3.55 | 2.34 | 1.59 | 5.08 | 2.01 |
| mo-noidmap | 3.19 | 3.55 | 2.32 | 1.57 | 5.12 | 1.96 |
| mo-noidmap-nofork | 3.41 | 3.50 | 2.36 | 1.60 | 5.14 | 2.02 |
| mo-fields-native | 4.77 | 5.21 | 1.45 | 1.56 | 6.62 | 1.58 |
| mo-qb | 1.97 | 1.48 | 1.29 | 1.31 | 1.74 | 1.51 |
| mo-kysely | 0.99 | 1.01 | 0.99 | 1.00 | 1.00 | 1.14 |
| mo-kysely-percall | 1.03 | 1.01 | 1.00 | 1.01 | 1.01 | 1.14 |
| mo-kysely-plugin | 2.03 | 2.52 | 1.31 | 1.37 | 2.36 | 1.47 |

p95 / p99 in us for the two ops the owner named (pooled, 5,000 samples): getById mo-default 839 / 2,691, mo-qb 489 / 1,522, mo-kysely 224 / 626, kysely 224 / 779. List recent 200: mo-default 4,738 / 12,274, mo-qb 1,681 / 4,585, mo-kysely 831 / 2,249, kysely 827 / 2,378. All other cells are in the JSON.

How this compares with the data-layer numbers: ratios agree (getById 3.3x here vs 3.6x there; list 200 5.1x vs 4.4x); absolute values differ (getById 206 vs 321 us, list 200 1,668 vs 1,489 us) because the load on the machine and the DB layout differ (here MikroORM's own DDL for all variants). Treat the ratios as the result.

### 3.2 Where the time goes (CPU profile, default MikroORM, list recent 200)

Method: `src/profile.mjs` runs only the `mo-default` list-recent-200 loop (4,000 calls after 1,000 warm-up, argument closures built beforehand) under the V8 sampling profiler through `node:inspector` (the same profile format as `node --cpu-prof`), 100 us sampling. `src/analyze-prof.mjs` sums self time per function and groups by package and source file. Native frames with no URL (the `stmt.all` call inside better-sqlite3) are attributed to the JS function that called them. The profile was repeated three times (load 9 to 17 during the runs); the shares below are the range over the three.

| Group (self time, share of CPU samples) | mo-default list 200 | plain Kysely list 200 |
|---|---|---|
| DB driver: native `stmt.all` (SQLite plus rows to objects), `prepare`, Kysely `executeQuery` | 28% to 31% | 79% to 82% |
| @mikro-orm/core hydration and entity factory (`EntityFactory.create`, `hydrate`, `EntityHelper`) | about 16% | 0 |
| @mikro-orm/core unit of work (`UnitOfWork.register` alone 6.5%, `normalizeEntityData`) | about 9% | 0 |
| @mikro-orm/sql query building (SQL text from the filter object) | about 8% | 0 |
| @mikro-orm/core utils (`QueryHelper.processWhere`, `Utils.unique`, `callCompiledFunction`) | about 7.5% | 0 |
| @mikro-orm/core EntityManager (`find`) | about 5.7% | 0 |
| @mikro-orm/core identity map | about 2.8% | 0 |
| Kysely compile/transforms | about 1% | about 8% |
| the spike's row normaliser, node internals, GC, other | about 10% | about 10% |

Per-call versus per-row (from the bench, partly inferred): getById (1 row) costs 144 us more than Kysely (206 vs 62), so a fixed per-call cost of about 140 us (query building 17.7% and EntityManager 8.8% of the getById profile; driver 31.5% there vs 64% for Kysely). List-200 costs 1,340 us more than Kysely; after removing the 144 us fixed part, about 6 us per row (1,668 - 328 - 144 = 1,196 us over 200 rows; inferred, not measured per row).

Driver floor: a plain better-sqlite3 prepared statement for the same list-200 query ran 211 to 278 us median per call (two runs), and for getById 5 to 6 us. Plain Kysely adds about 50 to 120 us per call (list 200: 328 to 374 us total vs 211 to 278 us) on top of that (its profile: compile 8.6%, `prepare` 4% to 8%; neither Kysely nor MikroORM caches prepared statements: `prepare` shows in every profile).

So for the 5x list-200 gap: the SQL is identical (`select q0.* from quakes as q0 where q0.time >= ? and q0.mag >= ? order by q0.time desc limit ?` against Kysely's same query; logged with `src/sql-log.mjs`) and the driver is the same, so about 70% of MikroORM's CPU time (the 28% to 31% driver share) is ORM work, mostly turning 200 rows into 200 managed entity instances and back into plain objects. In absolute terms the driver part is about 330 us of 1,668 us (Kysely's total, as the driver-plus-Kysely floor).

Another difference seen in the SQL log: `persist().flush()` sends `begin`, the insert, `commit` (3 statements); `em.insert` sends the insert alone. This explains the insert row: default 303 us, native `em.insert` 188 us, Kysely 129 us.

### 3.3 Notes per faster path

- Identity map off (`disableIdentityMap`): no effect. list 200 1,681 us vs 1,668 us (+1%), getById 198 vs 206. The docs say it "will create new context, load the entities inside that, and clear it afterwards" [S4]: the entities are still created and hydrated, and the profile shows identity map at only about 2.8% of samples. The per-call `fork()` is also not the cost: mo-noidmap-nofork equals mo-default within noise (211 vs 206 us getById).
- Partial loading (`fields`) plus native writes: reads got slower than default (getById 296 vs 206 us, list areas 495 vs 338, list 200 2,173 vs 1,668; spreads do not overlap). I did not profile why; unverified. The native `em.insert` is faster than `persist().flush()` (188 vs 303 us) and the tx with native inserts is faster (458 vs 579 us), because there is no unit-of-work commit wrapper.
- QueryBuilder raw rows: closes about half the gap: 1.5x to 2x plain Kysely on reads (getById 122 us, list 200 573 us) and 1.3x to 1.5x on writes. It still does MikroORM's query building (about 16% of its profile) and the metadata mapping of column names to property names.
- `em.getKysely()` with no options: no gap on 5 of 6 ops (0.99x to 1.01x of plain Kysely), 1.14x on the tx (328 vs 289 us; the cost of `fork().transactional` plus `tem.getKysely()`). Reason from source: with no options it returns the connection's own Kysely client, `let kysely = ctx ?? this.getConnection(options.type).getClient();`, and wraps it with the plugin only when an option is given [S2]. Calling `getKysely()` every time costs nothing measurable (64 vs 62 us).
- `getKysely()` with the plugin options: 2.0x to 2.5x plain Kysely on reads (getById 125 us, list 200 776 us), 1.3x to 1.5x on writes. It buys property and entity names in queries and `Date` conversion [S1]; with it the Kysely code is no longer plain Kysely code. Which single option costs what was not isolated.

## 4. Does it still work on MongoDB (DB_TYPE=mongodb)?

Checked by `src/mongo-api-check.mjs` (builds a MikroORM with the Mongo driver, `connect: false`, and asks the EntityManager what it has) and by reading `MongoEntityManager.d.ts` [S10]. No mongod was run, so this checks that the API exists, not that it behaves the same on a live server.

| Faster path | On the Mongo driver? | If not, rewrite for Mongo |
|---|---|---|
| `em.find/findOne` + `disableIdentityMap` | Yes (core `EntityManager` option) | none |
| `fields` partial loading | Yes (Mongo driver builds the projection, `MongoDriver.buildFields`) | none |
| `em.insert`, `em.upsert` | Yes (core; "Calling this has no side effects on the context") [S6] | none |
| `em.createQueryBuilder` / `qb` + `execute()` | No (SQL only: `SqlEntityManager`) [S10] | per hot query, a native Mongo call through `em.getCollection(Entity)` (exists, returns the `mongodb` `Collection`) |
| `em.getKysely()` (with or without options) | No (SQL only) [S10] | same as above |

Rewrite size when moving a hot query from the QB or Kysely path to Mongo: the equivalent native driver code in the data-layer spike (`spikes/data-layer/ts/src/mongo/raw-mongo.ts`) is 2 lines for getById (lines 26-27), 2 for list areas (37-38), 2 for list recent (52-53), 1 for insert (49), 1 for upsert (50); the tx needs the session passed into every call (`client.withSession` / `withTransaction`, lines 80-82). In the spike each QB or Kysely hot query is a single statement (the tx is 7 lines), so the Mongo equivalent is about 1 to 2 lines per hot query plus ObjectId conversion and a session parameter, as counted by hand from those two files. A team that keeps the first two rows only (`disableIdentityMap`, `fields`, `em.insert`/`em.upsert`) rewrites nothing, but, per section 3, those do not close the gap.

## 5. Repo health (from `docs/research/repo-health.md`)

Row `mikro-orm/mikro-orm`, as written there (column meanings are in that file; not remeasured): PR 9.1 / 104.3; issues 27.8 / 102.2; issue close 0.4 / 13.4 (n=451); 0.97 (1331/1375); 70 (rel); dated 2026-12-18; 1 (1718 commits, 96 authors); 6.5; branch master, 14 open issues.

## 6. Data favors

- Where the time goes: data favors ORM-side work, not the database. In the list-200 profile the driver (stmt.all, prepare, executeQuery) is 28% to 31% of CPU samples for mo-default against 79% to 82% for plain Kysely, with the same SQL, the same better-sqlite3 and the same Kysely; hydration and entity factory (about 16%), unit of work (about 9%) and query building (about 8%) are the largest MikroORM parts.
- Do MikroORM's faster paths close the gap: data favors `em.getKysely()` with no options, because it measured 0.99x to 1.01x of plain Kysely on 5 of 6 ops (1.14x on the tx). QueryBuilder `execute()` halves the gap (1.5x to 2x). Identity map off and no fork did not help (1.00x of default); `fields` made reads 1.3x to 1.5x slower than default.
- Plugin options on `getKysely()`: they cost 2.0x to 2.5x on reads versus plain Kysely.
- Mongo: data favors no hot-path trick that is both fast and portable: the fast paths (`getKysely`, QueryBuilder) do not exist on the Mongo EntityManager; the portable ones (`disableIdentityMap`, `fields`, `em.insert`) did not close the gap.

## 7. Open questions and limits

- Machine shared and loaded (load average 9 to 15 during the final runs); numbers are relative. Run-to-run medians differ 10% to 35%; differences under that (for example 1.00x vs 1.14x) need a quieter machine to confirm.
- SQLite only, one connection, one process, `EntitySchema` entities. Decorator or `defineEntity` styles, relations loaded with `populate`, joins, pagination and bulk inserts were not measured; the per-row ORM cost may differ with relations.
- The profile attributes native time to the calling JS function; native time for the same query varied between profiles (about 500 to 940 us per call, by contention), so use the shares, not the absolute milliseconds. The 30% driver share was stable across three profiles (27.7%, 27.9%, 31%).
- Why `fields` is slower than default was not investigated.
- `getKysely()` returns plain rows (no entities, no hooks unless the plugin is on); the repository code must map rows to domain objects itself, as the spike does in `src/variants.mjs`. A mixed codebase (entities for writes with hooks, `getKysely()` for hot reads) was not built or timed beyond these ops.
- MongoDB availability is an API check, not a run.
- Not measured: memory (RSS about 325 to 510 MB for the 9 variants together in one process), cold start, concurrency.

## Reviewer notes (main session, 2026-12-20)

Rerun of `sh run-all.sh` by the main session (load average 8.5 to 16, other agents running). Absolute medians were higher (Kysely getById 88 us, list-200 450 us), but the ratios to plain Kysely reproduced: MikroORM default 3.92x getById and 5.05x list-200; QueryBuilder 2.26x and 1.85x; `em.getKysely()` without options 1.01x and 0.98x. The committed results file is the agent's run; the rerun output was not kept.
