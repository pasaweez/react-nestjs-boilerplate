# How the field compares Node.js ORMs (research only)

Fetch date for every source below: 2026-12-19. No code was written and no benchmark was run.

Caveat on quotes: pages were read through a fetch tool that summarises with a small model and caps quotes at about 125 characters. Quotes are as returned by that tool and were not diffed against raw HTML. Web-search snippets are marked "search only" and are weaker than fetched pages. Anything not found is marked "unverified".

## 1. Candidates and DB support

Requirement: Postgres, SQLite and MongoDB switchable with only the data layer changing.

| Candidate | Postgres | SQLite | MongoDB | Source |
|---|---|---|---|---|
| MikroORM | yes | yes | yes (`@mikro-orm/mongodb`) | S1 |
| TypeORM | yes | yes | yes ("basic") | S2, S3 |
| Prisma | yes | yes | yes, but v6.19 only for now | S4, S5 |
| Drizzle | yes | yes | no | S6, S7 |
| Kysely | yes | yes | not listed | S8 |
| Sequelize | yes | yes | not listed | S9 |
| Mongoose | no (Mongo only) | no | yes | S10 |

Shortlist for the stated requirement: MikroORM, TypeORM, Prisma. Drizzle, Kysely, Sequelize and Mongoose each cover only one side (SQL or Mongo).

### 1.1 Evidence per candidate

**MikroORM**
- S1, https://mikro-orm.io/docs/quick-start, section "Installation": drivers listed as "# for mongodb", "# for postgresql (works with cockroachdb too)", "# for sqlite", plus mysql, mariadb, libsql, pglite, sql.js, mssql, oracle.
- S11, https://mikro-orm.io/docs/usage-with-mongo, section "Transactions": "MongoDB driver supports transactions." and "you need to use replica set (see run-rs)". Also "implicit transactions are disabled by default" and "you need to explicitly create all collections before working with them".
- S11, section "ManyToMany Collections with Inlined Pivot Array": "in mongo we can leverage available array type to store array of collection items (identifiers)." Populate: page does not discuss it (unverified for Mongo populate).
- S11 limits: "using `host` or `port` is not supported."; "Only `_id: ObjectId` will be saved in the database. `id: string` is virtual and is also optional."; native methods "do not hydrate results to entities, and they do not trigger lifecycle hooks."
- S12, https://mikro-orm.io/docs/migrations, intro: "install `@mikro-orm/migrations` package for SQL driver" or "`@mikro-orm/migrations-mongodb` for MongoDB". Section "Limitations / MongoDB": "no nested transaction support", "no schema diffing", "only blank migrations are generated". Section "MongoDB support": "the collections need to exist upfront, and you need to run a replicaset."
- Two different migration packages means migration files are not shared between SQL and Mongo.

**TypeORM**
- S3, https://typeorm.io/docs/getting-started, "Features": "Supports MySQL / MariaDB / Postgres / CockroachDB / SQLite / Microsoft SQL Server / Oracle / SAP Hana / sql.js." and "Supports MongoDB NoSQL database."
- S2, https://typeorm.io/docs/drivers/mongodb, section "MongoDB support": "TypeORM has basic MongoDB support (Node.js driver **v7 or later**)." and "Most of TypeORM functionality is RDBMS-specific, this page contains all MongoDB-specific functionality." Entities: "you must use `@ObjectIdColumn` instead of `@PrimaryColumn` or `@PrimaryGeneratedColumn`."
- S2, section on EntityManager: "You can use the majority of methods inside the `EntityManager` (except for RDBMS-specific, like `query` and `transaction`)." This reads as the `transaction` method being excluded for Mongo. Replica-set requirement: unverified.
- Migrations for Mongo: not covered by S2 or S13 (https://typeorm.io/docs/migrations/why, which describes migrations as "a single file with SQL queries"). Unverified; likely not supported.
- Relations: the Mongo page shows embedded subdocuments only; no relation or populate feature stated. Unverified.

**Prisma**
- S4, https://www.prisma.io/docs/orm/reference/prisma-schema-reference, "datasource": provider type "String (postgresql, mysql, sqlite, sqlserver, mongodb, cockroachdb)".
- S5, https://www.prisma.io/docs/orm/overview/databases/mongodb, top banner: "MongoDB support for Prisma ORM v7 is coming in the near future." The page recommends v6.19 for MongoDB.
- S5, "Enabling replication": "MongoDB only allows you to start a transaction on a replica set." Error: "Transactions are not supported by this deployment". Also "The MongoDB database connector uses transactions to support nested writes." So Prisma Mongo needs a replica set (a single-node replica set is accepted).
- S5, "No support for Prisma Migrate": "Currently, there are no plans to add support for Prisma Migrate". Also "Management of `@unique` indexes is realized through `db push`." And you can "use `db push` to push changes in your schema to the database".
- S5, relations: "MongoDB does not have the concept of defining relations via foreign keys"; Prisma "will allow you to emulate relations between the collections." Cyclic: "you must set a referential action of `NoAction`". Introspection gives "a schema with no relations".
- S5 limits: `@@id` not supported ("primary keys in MongoDB are always on the `_id` field of a model."); `autoincrement()` "does not work with the `ObjectID` type"; Prisma "does not support fields starting with `_`" so use `@map("_id")`; `Decimal` "Currently unsupported"; `count()` on large collections "can hit query execution time limits".

**Drizzle**
- S6, https://orm.drizzle.team/docs/overview, "Serverless?": "We support all major PostgreSQL, MySQL, SQLite, SingleStore, MSSQL or CockroachDB drivers out there". MongoDB never mentioned.
- S7, https://github.com/drizzle-team/drizzle-orm/discussions/231 (search only, quote not fetched): maintainer said "Currently it's out of scope for this project, since we focus on SQL databases. If we were to build an ORM for MongoDB, it would be a different library." Mark as search-only.

**Kysely**
- S8, https://kysely.dev/docs/getting-started, "Dialects": "There are 5 built-in dialects for PostgreSQL, MySQL, Microsoft SQL Server (MSSQL), SQLite, and PGlite." MongoDB not mentioned. It is a query builder, not an ORM (inference from the product; not quoted).

**Sequelize**
- S9, https://sequelize.org/docs/v6/getting-started/, "Connecting to a database": "dialect: /* one of 'mysql' | 'postgres' | 'sqlite' | 'mariadb' | 'mssql' | 'db2' | 'snowflake' | 'oracle' */". MongoDB never mentioned.
- S14, https://docs.nestjs.com/techniques/database, "Overview": Sequelize is "a promise-based ORM for SQL databases."

**Mongoose**
- S14: "Mongoose schemas and models for MongoDB."
- S10, https://mongoosejs.com/docs/transactions.html: the page never mentions replica sets (unverified from Mongoose docs; the replica-set rule comes from MongoDB itself, see S5 quote).
- S15, https://mongoosejs.com/docs/populate.html, intro: population is "the process of automatically replacing the specified paths in the document with document(s) from other collection(s)." Limits: "there is no way to make `populate()` filter stories based on properties of the story's `author`." and `perDocumentLimit` "will execute a separate query for each story, which may cause `populate()` to be slower."
- Migrations in Mongoose: unverified (not checked).

### 1.2 Prisma provider: env var or prisma.config.ts

Answer: the datasource `provider` CANNOT be set from an env var. It cannot be set in `prisma.config.ts` either.

- S16, https://github.com/prisma/prisma/issues/26887, title "Datasource provider replacement for testing", state Open, kind/feature, no maintainer comment. Error quoted in the issue: "A datasource must not use the env() function in the provider argument."
- S17, https://github.com/prisma/prisma/discussions/3101, reply dated 2020-07-22: "Currently Prisma doesn't support passing the provider via an environment variable". The replier is not labelled a maintainer on the page. Age: 2020, so it is old evidence; the 2025 issue S16 is the current evidence.
- S18, https://github.com/prisma/orm/issues/3834, "Deprecation of provider array notation", closed 2021-05-05. Quote: "Provider arrays were removed as of 2.22.0." Reason: "migrations are now SQL-based and generated depending on the provider." Also "we made it look like a single Prisma data source could work interchangeably with any of our supported database vendors." (Strongest official statement against swapping providers.)
- S19, https://www.prisma.io/docs/orm/reference/prisma-config-reference, "Supported datasource fields": only `url` and `shadowDatabaseUrl` are documented. `env()` applies to `url`. "directUrl" "has been removed in Prisma ORM v7". No `provider` key.
- S4: "Connection URLs (`url`, `directUrl`, `shadowDatabaseUrl`) are configured in `prisma.config.ts`, not in the schema file." `provider` stays in the schema as a plain string. "You can only have **one** `datasource` block in a schema."
- Workarounds (search only, https://community.redwoodjs.com/t/re-prismas-lack-of-provider-env-support-in-schema-file/231): rewrite the schema file with a script before `prisma generate`. Generated migrations still embed the provider.
- Confidence: high that the env() error exists as of the 2025 issue; I did not run Prisma 7 to confirm today's behaviour (not allowed in this task).

### 1.3 One Prisma schema for SQL and Mongo, and migrate on Mongo

- No Prisma doc found that says one schema can target both SQL and Mongo. Unverified as a documented feature.
- Inference from S4, S5, S18: the schema has one datasource and one fixed provider. Mongo models need `@map("_id") @db.ObjectId` style ids, and `@@id` and `autoincrement()` are unsupported on Mongo. So a single schema file cannot be shared; two schema files (one per provider) with two generated clients is the realistic route.
- `prisma migrate` does not apply to MongoDB: S5 "Currently, there are no plans to add support for Prisma Migrate"; use `db push`. SQL providers use `migrate`. So a Prisma-only dual setup needs two migration workflows.

## 2. Published ORM benchmarks

### 2.1 Prisma orm-benchmarks (repo) and blog post
- Repo S20: https://github.com/prisma/orm-benchmarks. Author: Prisma org. Vendor bias: yes (Prisma is a subject). Self-description: "the app that was used to collect the data for ORM benchmarks"; purpose "compare query latency of TypeScript ORMs."
- Blog S21: https://www.prisma.io/blog/performance-benchmarks-comparing-query-latency-across-typescript-orms-and-databases (dated 2024-07-23 in the fetched page). A banner says it is not kept current and links to a newer Prisma 8 benchmark; that newer page was not fetched (unverified).
- Workloads: "We have created 14 equivalent queries for Prisma ORM, TypeORM and Drizzle ORM." Schema: "4 Prisma models (5 tables because of one implicit m-n relation ...)". Drizzle tested via its Query API.
- Metric: "The query latency for each query is measured via performance.now()". Latency only; no throughput, memory, cold start.
- Reported statistic: "The table displays the *median* values of the 500 iterations". Outliers: values above p99 removed.
- Setup: "This executes the pre-defined queries 500 times against a data set of 1000 records per table." Pool: "All benchmark iterations use the default connection pool sizes of the respective ORM / driver library." Warm-up: not mentioned. Connection: "established at the beginning of each script and closed at the end." DBs: Postgres on AWS RDS, Supabase, Neon; client on EC2. Repo README: defaults `--iterations` 2 and `--size` 50; pool size and warm-up not stated.
- Criticism, from the authors themselves: "When companies publish performance benchmarks, these will typically show that their products are the fastest in the market"; "we haven't done any mitigation to reduce the impact of the DB-level or the OS-level caches."; "we didn't add special indexes to the schema and sometimes used intentionally simplistic queries"; some queries "dropping down to using their SQL query builders." Conclusion: "it's possible to write fast as well as slow queries with each ORM library."
- Third-party criticism: only a search-only note that ZenStack forks the repo and a reviewer asked for tool versions and environment details (https://github.com/zenstackhq/zenstack-docs/pull/498, not fetched). No independent audit found.

### 2.2 Drizzle benchmarks
- S22: https://orm.drizzle.team/benchmarks. Author: Drizzle team, repo drizzle-team/drizzle-benchmarks. Self-flagged bias: heading "Biased benchmarks", "Take them with a grain of salt, ofc".
- Workloads: "a production-like E-commerce request mix"; seed sizes "nano | micro"; Postgres only.
- Metrics: "avg latency", "peak: … req/sec", "Failed requests", "avg CPU load". Headline: "peaks at 23.8k reqs/s with 4,800 concurrent users, averaging a ~55ms p95 latency". Concurrency "1x2x4x8x16x32x". "request roundtrip is the most important metric when it comes down to the server-side performance".
- Setup: server "Lenovo M720q", "Intel Core i3-9100T", "RAM 32GB DDR4 2666MHz"; load generator on a separate Beelink mini PC over "a direct 1Gb ethernet link"; DB "42MB of E-commerce data (~370k records)". Number of runs and pool size: not stated.
- Compared: Drizzle v1.0.0-rc.6 against Prisma v8.0.0-rc.33 and v7.10.1, and against Go v1.27.4. Page values rendered as 0/NaN in the fetch (dashboard JS), so numbers are not verified.
- Criticism (search only, weak): toolchew says there are "no neutral third-party benchmarks for Prisma 7.x vs Drizzle" (https://toolchew.com/en/review-prisma-2026/, not fetched). A claim that Drizzle could not reproduce Prisma's 3x claim is unverified.

### 2.3 MikroORM benchmarks
- No official MikroORM performance docs or benchmark page found in one search. Unverified that none exists.
- Third-party, S23: https://github.com/rogerpadilla/ts-orm-benchmark. Author: rogerpadilla, who discloses bias: "I wrote UQL, so read the tables rather than my summary of them." Compares Drizzle 0.45.4, MikroORM 7.2.15, Prisma 7.10.1, Sequelize 6.37.8, TypeORM 1.1.4, UQL.
- Workloads: 7-step lifecycle over a Company/User schema; published steps insert 10 rows, read with WHERE/SORT/LIMIT 200, nested read of 50 parents with children.
- Metrics: "Median µs per operation over 1000 rounds, after 250 warmup rounds, interleaved and rotated."; precision "±5.4% or tighter at 95% confidence"; memory "Median KB allocated per step over 60 rounds after 60 warmup"; type safety "12 probes per entry". Setup: "One connection each, no pooling"; Postgres native, Apple M4 Max.
- Own disclaimers: "Nothing here speaks to pooling or concurrency, HTTP and SSR, cold start, bundle size, transaction throughput"; "The memory table is allocation per request, not resident set". Result order: "UQL < Drizzle < TypeORM < Sequelize < Prisma < MikroORM". Useful as a method template (warm-up, interleaving, confidence intervals); its numbers are single-author, single-machine.

### 2.4 TechEmpower Framework Benchmarks (test types)
- S24: https://github.com/TechEmpower/FrameworkBenchmarks/wiki/Project-Information-Framework-Tests-Overview, "Test Types". Authors: TechEmpower, a consultancy; it benchmarks frameworks, not ORM-vs-ORM (inference: the tests mix framework, ORM, driver and pool).
- Single query: tests "the framework's object-relational mapper (ORM), random number generator, database driver, and database connection pool."
- Multiple queries: "Multiple rows are fetched to more dramatically punish the database driver and connection pool."
- Fortunes: "Exercises the ORM, database connectivity, dynamic-size collections, sorting, server-side templates, XSS countermeasures."
- Updates: "exercises the ORM's persistence of objects and the database driver's performance at running UPDATE statements or similar."
- Concurrency: single query and fortunes "concurrency levels ranging from 16 to 512"; multiple queries and updates "512 concurrency only" at 1, 5, 10, 15, 20 queries. Warm-up: "a warm-up will occur prior to capturing performance data" (Caching section only). Duration and formal metric definitions: not stated on this page (unverified). Published criticism of TechEmpower: not searched.

### 2.5 What the benchmarks share and where they differ
- Shared: Postgres only, no Mongo, no SQLite in any of the four sources. None of them tests our dual SQL/Mongo requirement.
- Differ: latency per query on one connection (Prisma blog, ts-orm-benchmark) versus HTTP load with concurrency (Drizzle, TechEmpower). Only ts-orm-benchmark reports warm-up counts, CIs and memory. Pool size is "default" or "none" in all; none varies pool size.

## 3. Repo health metrics

### 3.1 CHAOSS (https://chaoss.community/kb/)
Pages have no "Description" heading; the equivalent is "Overview" and "Question". Quotes capped at about 125 characters by the tool.
- Time to First Response, S25 https://chaoss.community/kb/metric-time-to-first-response/, "Question": "How much time passes between when an activity requiring attention is created and the first response?" Overview: "Measuring this metric helps to understand the responsiveness of a project's community and its overall health."
- Issue Resolution Duration, S26 https://chaoss.community/kb/metric-issue-resolution-duration/, "Question": "How long does it take for an issue to be closed?" Overview: "Issue Resolution Duration measures how long an issue remains open, on average, before it is closed."
- Change Request Closure Ratio, S27 https://chaoss.community/kb/metric-change-request-closure-ratio/, "Question": "Is the project keeping up with change requests?" Overview (excerpt): "measuring the ratio between the total number of change requests closed during a time period versus the total number of open". The excerpt is cut mid-sentence by the tool; read the page for the full definition.
- Release Frequency, S28 https://chaoss.community/kb/metric-release-frequency/, "Question": "How often does a project publish a release of their software / artifact?" Overview: "Release Frequency measures the frequency of project software / artifact releases over time." and "A consistent release frequency may indicate a more stable or mature project."
- Contributor Absence Factor, S29 https://chaoss.community/kb/metric-contributor-absence-factor/, "Question": "How high is the risk to a project should the most active people leave?" Overview: it works "by identifying the smallest number of contributors responsible for 50% of total contributions." and "This metric was previously called "Bus Factor."" Worked example: 2 contributors made 1,433 of 2,475 contributions, so the factor is 2.

### 3.2 OpenSSF Scorecard checks (S30 https://github.com/ossf/scorecard/blob/main/docs/checks.md)
- Maintained (risk High): "This check determines whether the project is actively maintained." Detail: "If there is at least one commit per week during the previous 90 days, the project receives the highest score."; "If the project is archived, it receives the lowest score."; "This check will only succeed if a GitHub project is >90 days old."
- Code-Review (High): "This check determines whether the project requires human code review before pull requests (merge requests) are merged." Detail: looks at "the most recent changes (over the last ~30 commits)"; bot reviews "do not count as code review."
- Vulnerabilities (High): open unfixed vulnerabilities in code or dependencies (OSV).
- Security-Policy (Medium): "This check tries to determine if the project has published a security policy."
- Dependency-Update-Tool (High): Dependabot or Renovate in use.
- CI-Tests (Low): "runs tests before pull requests are merged."
- Contributors (Low): "recent contributors from multiple organizations".
- Signed-Releases (High), Pinned-Dependencies (Medium), Branch-Protection (High).
- Relevance: Maintained, Code-Review, Vulnerabilities, Security-Policy, Contributors, Signed-Releases. Scorecard measures security hygiene, not API quality or responsiveness; pair it with CHAOSS responsiveness metrics.

## 4. DX criteria

No published ORM DX rubric was found. What was checked:
- NestJS database docs, S14 https://docs.nestjs.com/techniques/database: "Overview" only. It gives neutral one-line descriptions and no DX criteria, ranking or comparison. Useful facts: "Nest is database-agnostic"; "The Nest team maintains the TypeORM, Drizzle, Mongoose and Sequelize packages."; MikroORM's package is "maintained by the MikroORM team"; Prisma "has no Nest-specific package". Criterion implied: first-party Nest integration.
- State of JS 2024 libraries page, S31 https://2024.stateofjs.com/en-US/libraries/: no Data Layer or ORM section and no ORMs named on this page. Its generic criteria are Experience ("Used it", "Heard of it"), Sentiment ("Positive", "Neutral", "Negative") and Retention ("percentage of users who would use a library again"); libraries "used by less than 10% of survey respondents are not included." Whether another State of JS page covers ORMs: unverified.
- Prisma blog on adoption (search only, https://www.prisma.io/blog/how-prisma-orm-became-the-most-downloaded-orm-for-node-js): npm download counts; vendor source and the post itself warns downloads no longer approximate developers.
- Gap: DX criteria must be defined by us. Candidates drawn from what the sources above discuss: type inference and type-check cost (Prisma blog on type checking, search only), schema and migration workflow, Nest integration, relation/populate ergonomics, edge/bundle size.

## 5. Proposed metric list for our benchmark

Source tags refer to sections above. "Ours" means no source defines it; it is our proposal.

Portability (the core requirement)
1. Switch test: can the same service and test suite run on Postgres, SQLite and Mongo changing only the data layer? Count files and lines that differ. Source: ours, motivated by 1.1 to 1.3.
2. Mongo gates: migrations available, replica set needed, relations/populate work, listed limits. Source: 1.1 (S5, S11, S12).
3. Migration workflows count (one or two). Source: S5, S12.

Performance (latency per query, Postgres, SQLite, Mongo each)
4. Median latency per operation with warm-up, interleaved order, and 95% CI. Source: S23 method; median and 500 iterations from S21.
5. p95 and p99 latency under concurrency. Source: S22 (p95) and S24 (concurrency levels 16 to 512).
6. Throughput (req/s) and failed requests. Source: S22.
7. Workloads: single read by id, multiple reads (1, 5, 10, 15, 20 queries), update, insert, nested read with relations, Fortunes-style read-sort-render. Source: S24 test types; nested and insert from S23; Prisma's 14-query set from S21.
8. Memory per operation and resident set. Source: S23 (allocation per request; it warns this is not resident set).
9. Cold start and bundle size. Source: S23 lists them as not measured, so they are gaps; add as ours.
10. Pool size as a variable (default, small, large). Source: S21 and S22 leave it default or unstated; ours.
11. Run count and environment disclosure (hardware, versions, client and DB placement). Source: S21 caveats and ZenStack review comment (search only); report ours in full.

Repo health (each candidate repo)
12. Time to First Response. Source: S25.
13. Issue Resolution Duration. Source: S26.
14. Change Request Closure Ratio. Source: S27.
15. Release Frequency. Source: S28.
16. Contributor Absence Factor. Source: S29.
17. Scorecard: Maintained, Code-Review, Vulnerabilities, Security-Policy, Contributors. Source: S30.

DX (criteria are ours; no published rubric)
18. Nest integration: official package or provider recipe. Source: S14.
19. Type safety of query results and type-check time. Source: Prisma type-checking blog (search only, https://www.prisma.io/blog/why-prisma-orm-checks-types-faster-than-drizzle); ours for the rubric.
20. Lines of code and steps to add an entity, a relation and a migration, on each DB. Source: ours.
21. Community sentiment as a tie-break only: retention and usage. Source: S31 definitions (no ORM data found).

Bias controls
22. Declare who wrote each benchmark and publish our scripts. Source: S20 to S23 disclose bias themselves.
