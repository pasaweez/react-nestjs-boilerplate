# Sources: prisma8 (Prisma 8 rc vs Prisma 7 / 6 / MikroORM)

All fetched 2026-12-20. Quotes are exact text. Files under `skills/` and `CONTRIBUTING.md` were read from a sparse clone of `https://github.com/prisma/orm` at commit `abc90cb7e82095c98a0d5c6d52db60b5b55cf0a0` (2026-12-18, `main`). Release notes come from `gh api repos/prisma/orm/releases`.

## S1. npm registry, package `prisma`

- URL: https://registry.npmjs.org/prisma (read with `npm view prisma dist-tags --json`)
- Section: dist-tags
- Quote: `"latest": "8.0.0-rc.45",` and `"next": "8.0.0-rc.45",`, `"prev": "7.10.1",`
- Also: `npm view @prisma/orm-mongo dist-tags` gave `"latest": "8.0.0-rc.29"`; the same for `@prisma/orm-sqlite` and `@prisma/orm-postgres`. `prisma@8.0.0-rc.45` depends on `"@prisma/orm-toolchain": "8.0.0-rc.29"`, `"@prisma/orm-postgres": "8.0.0-rc.29"`, `"@prisma/cli-engine": "0.12.2"`.
- Used for: the exact Prisma 8 version under test. The CLI number (rc.45) and the ORM package number (rc.29) differ; GitHub release tags follow the ORM number.

## S2. GitHub release v8.0.0-rc.29

- URL: https://github.com/prisma/orm/releases/tag/v8.0.0-rc.29 (published 2026-12-17)
- Section: opening paragraph
- Quote: "This release makes the last changes to names, files and output before 8.0 fixes them."
- Section: opening paragraph, third
- Quote: "The ORM commands of this release need the `prisma` version whose `@prisma/orm-toolchain` dependency is `8.0.0-rc.29`, which is published shortly after this release."
- Section: `## Breaking changes`, bullet 1
- Quote: "**The late-binding namespace is `unbound` everywhere.** `contract.json`, `contract.d.ts` and migrations called it `__unbound__`; they now use `unbound`, as PSL already did, which changes the storage hash of every contract that has it. That is every SQLite, MySQL, MariaDB and MongoDB project"
- Used for: stability (Q5): last-changes statement, and the size of a typical rc step.

## S3. GitHub release v8.0.0-rc.1

- URL: https://github.com/prisma/orm/releases/tag/v8.0.0-rc.1 (2026-08-07)
- Quote: "This is the first release on the v8 release-candidate line: releases are now versioned `8.0.0-rc.N` instead of `0.x` minors."
- Used for: the rc line has run since 2026-08-07.

## S4. GitHub release v8.0.0-rc.9 (MongoDB attributes)

- URL: https://github.com/prisma/orm/releases/tag/v8.0.0-rc.9
- Section: `## Breaking changes`
- Quote: "**MongoDB rejects previously ignored attributes.** Remove unsupported `@default`, `@updatedAt`, and `@db.*` attributes from MongoDB schemas only. They never produced defaults or timestamps in the MongoDB contract; these remain application responsibilities."
- Used for: why `@default(...)` on a Mongo field failed in my step 8 (observed error in `migrations/out-mongo.log`).

## S5. GitHub release v8.0.0-rc.23 (`prisma6Schema()`)

- URL: https://github.com/prisma/orm/releases/tag/v8.0.0-rc.23 (2026-11-06)
- Section: `## Breaking changes`
- Quote: "**The Prisma 6 MongoDB reader keeps indexes as Prisma 6 wrote them.** `prisma6Schema()` no longer merges indexes."
- Quote: "A contract read with `prisma6Schema()` names each index as Prisma 6 did, such as `User_email_key`"
- Used for: Q4, the index names the reader expects.

## S6. GitHub release v8.0.0-rc.24 (MongoDB plans)

- URL: https://github.com/prisma/orm/releases/tag/v8.0.0-rc.24
- Quote: "**MongoDB plans rewrite the documents a schema change touches.** A validator change that `migration plan` or `db update` writes now checks every document first, and the apply stops with `MIGRATION.PRECHECK_FAILED` while a document does not fit the new validator."
- Quote: "A new required field is filled with a temporary value in the documents that lack it, unless `--backfill` names it."
- Used for: Q3 Mongo behaviour (rename, rollback fill with 0).

## S7. `CONTRIBUTING.md` in prisma/orm, section "Status"

- URL: https://github.com/prisma/orm/blob/main/CONTRIBUTING.md
- Quote: "Prisma 8 ships as a release candidate (`8.0.0-rc.N`), and `8.0.0` final is expected within four to eight weeks."
- Quote: "**Expect breaking changes between release candidates.** APIs, contract schemas, on-disk formats, and CLI flags can shift without a deprecation cycle."
- Quote: "Prisma 7 is the exception: it is maintained on the `v7` branch for eighteen months after `8.0.0` final."
- Date of the "four to eight weeks" line: first commit that contains it is `121f9db200a4a6d65ad9a37c82a8805611b503fd`, 2026-09-11, "Replace the stale RC1 roadmap and early-access status with the release-candidate position (#30229)". Found by walking `gh api repos/prisma/orm/commits?path=CONTRIBUTING.md` and checking each version for the phrase. Four to eight weeks from 2026-09-11 ends 2026-11-06 at the latest; on 2026-12-20 it is 14 weeks. No newer date found.
- Used for: Q5 GA date: no calendar date; a relative estimate that has already passed.

## S8. `skills/prisma-8/references/queries.md`, section "What Prisma 8 doesn't do yet"

- URL: https://github.com/prisma/orm/blob/main/skills/prisma-8/references/queries.md
- Quote: "**Mongo package transactions.** `@prisma/orm-mongo/runtime` does not expose `db.transaction(...)`. Multi-document atomicity is not yet wrapped in the Prisma 8 Mongo package. Workaround: use the MongoDB driver's session API directly if you control the client binding (`mongoClient:` option)."
- Quote: "**Mongo ORM aggregates.** No `.aggregate(...)` / `.groupBy(...)` on `db.orm.<root>`."
- Quote: "**Mongo filter helpers on the database package.** Rich filters (`.in`, ranges, boolean composition) are filter expressions built with `MongoFieldFilter` and its siblings from `@prisma/orm-mongo/query-ast/execution`, not from `@prisma/orm-mongo/runtime`, and the ORM's `.where(...)` takes no callback."
- Used for: Q1, why the Mongo transaction tests fail and why range filters use string field names.

## S9. `skills/prisma-8/references/runtime.md`, section "Switch between Postgres, SQLite, and Mongo"

- URL: https://github.com/prisma/orm/blob/main/skills/prisma-8/references/runtime.md
- Quote: "The Mongo package shares `db.orm`, `db.close()`, and `[Symbol.asyncDispose]` but has no `db.sql` and no `db.transaction(...)`."
- Quote: "The contract source needs to be re-authored for the new target's idioms (Mongo expresses nested documents; Postgres expresses relations)."
- Used for: Q1 shared code and switching a service's DB.

## S10. `skills/prisma-8/references/contract.md`, key concepts, "An existing Prisma schema, during adoption"

- URL: https://github.com/prisma/orm/blob/main/skills/prisma-8/references/contract.md
- Quote: "`contract: prisma6Schema('prisma/schema.prisma')` from `@prisma/orm-mongo/config` reads a Prisma 6 MongoDB schema and takes no capability list, since MongoDB has none."
- Quote: "Only these two databases have such a form; MySQL, MariaDB and SQLite have none. The earlier Prisma keeps owning the database; after each change there, run `contract emit` and `db sign`. A construct Prisma 8 cannot express fails `contract emit` with a `PSL.PRISMA6_MONGO_*` or `PSL.PRISMA7_*` diagnostic."
- Used for: Q4. There is no Prisma 7 SQLite reader.

## S11. `skills/prisma-8/references/quickstart.md`

- URL: https://github.com/prisma/orm/blob/main/skills/prisma-8/references/quickstart.md
- Section "Your first arc", SQLite note. Quote: "`prisma orm init` scaffolds only `postgres` and `mongodb`; a SQLite project is wired by hand with the `@prisma/orm-sqlite` package"
- Section "What Prisma 8 doesn't do yet". Quote: "Only the Postgres target implements inference: on SQLite, MySQL and MongoDB, `contract infer` fails with `CONTRACT.INFER_UNSUPPORTED`, so write the contract by hand."
- Section "What Prisma 8 doesn't do yet". Quote: "Prisma 8 deliberately does not offer a "push-to-prod-without-a-migration" surface"
- Observed: `prisma orm init --target @prisma/orm-sqlite` did work in rc.29 (CLI rc.45) and wrote the SQLite files, so this note is out of date for this CLI.
- Used for: Q1 setup.

## S12. `skills/prisma-8/references/migration-model.md`, section "The graph"

- URL: https://github.com/prisma/orm/blob/main/skills/prisma-8/references/migration-model.md
- Quote: "Cycles are legal (a rollback edge back to an earlier hash creates one)."
- `prisma migration plan --help` (run locally, CLI rc.45): "$ prisma migration plan --to <migration-dir>^ --name rollback"
- Used for: Q3 rollback support. There is no down-migration file; a rollback is a new forward migration to an earlier contract.

## S13. `.env.example` written by `prisma orm init --target mongodb` (CLI rc.45)

- Source: local scaffold output, `spikes/prisma8/p8/svc-mongo/.env.example`
- Quote: "Requires MongoDB >= 8.0."
- Used for: all Mongo runs here used `mongo:8` (8.3.18). A team on Mongo 7 must upgrade for Prisma 8. Not verified: whether rc.29 refuses a Mongo 7 server (not tried).

## S14. Prisma 8 package READMEs and type files

- Source: `@prisma/orm-mongo@8.0.0-rc.29` `dist/runtime.d.mts`, `MongoBindingInput`: options are `binding`, `url`, `uri`, `mongoClient` with `dbName`. No `transaction` member on `MongoClient`.
- Used for: the driver-session workaround (`mongoClient:` option).
