# mikroorm-perf spike

Where MikroORM's SQLite time goes, and whether its own faster paths close the gap to Kysely. Report: `docs/research/mikroorm-perf.md`. Results: `results/mikroorm-perf-<date>.json`.

Pins: @mikro-orm/* 7.2.16, kysely 0.29.10, better-sqlite3 13.2.0, Node v24.20.0 (`export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH`).

Rerun everything (about 4 minutes; seeds a fresh `data/seed.db`, runs the correctness gate, 5 runs x (250 warm-up + 1000 rounds), aggregates):

    sh run-all.sh                      # random variant order per op (default)
    ORDER=rotate sh run-all.sh         # the first, order-biased pass

Seed times are relative to "now" (list recent = last 24 h), so rerun `node src/seed.mjs` if `data/seed.db` is older than a day.

Other commands (after the seed):

    node src/verify.mjs                                   # every variant returns the same rows and stores the same data; tx rolls back
    PROF=raw/prof/mo-default-listRecent200.cpuprofile node src/profile.mjs mo-default listRecent200 4000
    node src/profile.mjs floor listRecent200 4000         # plain better-sqlite3 prepared statement
    node src/analyze-prof.mjs raw/prof/mo-default-listRecent200.cpuprofile
    node src/merge-results.mjs <date>                     # add profile, verify and mongo check to the results JSON
    node src/mongo-api-check.mjs                          # which APIs exist on the Mongo EntityManager (no server)
    node src/sql-log.mjs                                  # SQL each MikroORM call sends

Files: `src/variants.mjs` (the 9 variants), `src/bench.mjs` (one interleaved run), `src/data.mjs` (same dataset recipe as the data-layer spike), `src/entities.mjs` (copy of the data-layer SQL entities).
