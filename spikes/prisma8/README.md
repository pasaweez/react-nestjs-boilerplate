# prisma8 spike (2026-12-20)

Prisma 8 rc on SQLite and MongoDB against Prisma 7.10.1 (SQLite), Prisma 6.19.3 (Mongo) and MikroORM 7.2.16. Report: `docs/research/prisma8.md`. Results: `results/prisma8-2026-12-20.json`.

Layout:
- `ts/`: copy of the data-layer harness (contract suite, interleaved latency bench, MikroORM, Prisma 7 and 6), Postgres removed. `ts/src/candidates.ts` loads Prisma 8 from `../../p8/dist/index.js`. `ts/probes/`: pragma readings, Prisma 8 list-recent probe, Prisma 6 Mongo seeding for the upgrade test.
- `p8/`: Prisma 8 rc. `svc-sqlite/` and `svc-mongo/` are the two services made with `prisma orm init` and edited (contract, emit). `src/` is the candidate (`sqlite.ts`, `mongo.ts`, `index.ts`). `mig-sqlite/`, `mig-mongo/`: migration scenario projects. `up6/`: Prisma 6 schema adoption (`prisma6Schema`) and a native-contract adoption (`up6/native`).
- `bench/`: seed, latency, secondary (RSS, cold start), concurrency, summaries.
- `migrations/`: scenario contracts per step, runner scripts, logs (`out-sqlite.log`, `out-mongo.log`).

Rerun (Node as in `docs/research/agent-brief.md`; container name `p8-mongo`, port 56900):

```
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH MONGO_HOST=localhost:56900
docker run -d --name p8-mongo -p 56900:56900 --cpus 2 --memory 2g mongo:8 mongod --port 56900 --replSet rs0 --bind_ip_all --wiredTigerCacheSizeGB 0.5
docker exec p8-mongo mongosh --port 56900 --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:56900"}]}).ok'
cd spikes/prisma8/ts && npm install && npm rebuild better-sqlite3 && npm run prisma:generate && npx tsc -p tsconfig.json && sh scripts/postbuild.sh   # build ts first: p8/src imports ts/dist/shared
cd ../p8 && npm install && ./build.sh      # build.sh copies the committed contract.json/.d.ts of svc-sqlite and svc-mongo next to the candidate, then compiles it
# to re-emit the contracts first: (cd svc-sqlite && npx prisma contract emit) && (cd svc-mongo && npx prisma contract emit)
cd ../ts
CAND=mikroorm,prisma,prisma8 DB_TYPE=sqlite node --test dist/test/contract.test.js
P8_MONGO_TX=driver CAND=mikroorm,prisma,prisma8 DB_TYPE=mongodb node --test dist/test/contract.test.js   # without P8_MONGO_TX Prisma 8 fails 3 of 9 (no db.transaction on Mongo)
cd .. && bench/seed.sh                      # contract tests drop the DBs: always reseed afterwards
bench/run-latency.sh && bench/run-secondary.sh && bench/run-conc.sh
python3 -I bench/summarize.py && python3 -I bench/collect.py
bash migrations/run-sqlite.sh > migrations/out-sqlite.log 2>&1
bash migrations/run-mongo.sh  > migrations/out-mongo.log 2>&1
docker rm -f p8-mongo
```

Upgrade test (question 4; needs the container, `DATABASE_URL='mongodb://localhost:56900/p8_up6?replicaSet=rs0'`):

```
cd spikes/prisma8/ts && node probes/seed-prisma6-mongo.mjs       # Prisma 6.19.3 seeds db p8_up6 (1,000 docs per collection)
cd ../p8/up6
npx prisma contract emit                                                    # prisma6Schema('prisma/schema.prisma'): fails on the string-id Quake model
npx prisma contract emit --config prisma.configB.ts && npx prisma db sign --config prisma.configB.ts && npx prisma db verify --config prisma.configB.ts   # schemaB.prisma = same schema without Quake
node query-b.mjs                                                            # Prisma 8 ORM reads the existing documents (run after emitting config B)
cd native && npx prisma contract emit && npx prisma db sign                 # hand-written Prisma 8 contract: sign fails (index names, validators)
npx prisma db update --dry-run && npx prisma db update && npx prisma db verify
```

Prisma 8 SQLite pragmas: the candidate sets WAL and `synchronous=NORMAL` through the raw SQL lane (`p8/src/sqlite.ts`, `applyPragmas`) so it matches Prisma 7 and MikroORM. Set `P8_PRAGMAS=default` to skip that. `P8_MONGO_TX=driver` makes the Mongo transaction go through a raw driver session (Prisma 8 Mongo has no `db.transaction`).

`prisma db push --force-reset` on Prisma 6 is blocked when it detects an AI agent; the Q4 seed uses a fresh database instead.
