# data-layer spikes

Domain: User, WatchArea, Quake (+ Alert for the DX test). One repository interface per entity (`ts/src/shared/domain.ts`, `go/internal/domain/domain.go`), one contract suite per language, run on Postgres 17, SQLite and Mongo 7 (single-node replica set).

Rerun (from this dir; Node and Go as in docs/research/agent-brief.md):

```
bench/up.sh                                   # postgres :55432, mongo rs :27017
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd ts && npm install && npm rebuild better-sqlite3 && npm run prisma:generate && npm run build
node --test dist/test/contract.test.js        # CAND=kysely DB_TYPE=sqlite to filter. NOTE: setup drops and recreates the DBs
cd ../go && GOBIN=$PWD/bin go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest
go test -run TestContract -count=1 .          # CAND=gorm DB_TYPE=mongodb to filter
go build -o bin/bench ./cmd/bench
cd .. && bench/reseed-and-go-latency.sh       # reseed all, Go latency 5 runs
bench/run-ts-latency.sh                       # TS latency 5 runs (needs a reseed first)
RUNS=5 TOTAL=3000 bench/run-secondary.sh      # concurrency, RSS, cold start
python3 -I bench/summarize.py ts; python3 -I bench/summarize.py go; python3 -I bench/summarize2.py 2026-12-19
```

Order matters: contract tests drop the databases, so reseed (`bench main.js seed`, `bin/bench seed`) before any benchmark.
Probes: `ts/typesafety/probes.ts` (tsc), `go/typesafety/run.sh`, `ts/src/probe/*.ts` (Drizzle SQLite async tx, TypeORM Mongo tx, Mongo gates).
Prisma: three schemas in `ts/prisma/`; Mongo needs the aliased Prisma 6.19 CLI and client (`prisma6`, `@prisma/client6`); `ts/scripts/postbuild.sh` copies the v6 runtime next to the generated Mongo client.

## One-library spike (2026-12-20): MikroORM, Prisma 7+6, Prisma 6 on SQLite, Deepkit, upper/db
Report `docs/research/data-layer-onelib.md`. SQLite plus Mongo only. Mongo container on port 56600 (`MONGO_HOST=localhost:56600`, both TS and Go read it):
```
docker run -d --name one-mongo -p 56600:56600 --cpus 2 --memory 2g mongo:7 mongod --port 56600 --replSet rs0 --bind_ip_all --wiredTigerCacheSizeGB 0.5
docker exec one-mongo mongosh --port 56600 --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:56600"}]})'
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH MONGO_HOST=localhost:56600
cd deepkit && npm install && node_modules/.bin/tsc -p .        # Deepkit needs TypeScript 6.0.3 (package.json); postinstall runs deepkit-type-install
cd ../ts && npm install && npm run prisma:generate && DATABASE_URL=file:/tmp/x.db node node_modules/prisma6/build/index.js generate --schema prisma/sqlite6.prisma && npm run build
CAND=mikroorm,prisma,prisma6sqlite,deepkit DB_TYPE=sqlite,mongodb node --test dist/test/contract.test.js
cd ../go && go build -o bin/bench ./cmd/bench && CAND=upperdb go test -run TestContract -count=1 .
node ../ts/dist/bench/main.js seed mongodb mikroorm,prisma,deepkit; node ../ts/dist/bench/main.js seed sqlite mikroorm,prisma,prisma6sqlite,deepkit
bin/bench seed sqlite upperdb,sqlc,gorm; bin/bench seed mongodb upperdb,sqlc,gorm
cd .. && bench/run-onelib-latency.sh && bench/run-onelib-secondary.sh
python3 bench/summarize-onelib.py ts; python3 bench/summarize-onelib.py go; python3 bench/onelib-collect.py ../../../results/data-layer-onelib-2026-12-20.json
bench/count-onelib.sh; bench/onelib-health.sh
migrations/ts/deepkit/run.sh seed; RENAME=hand migrations/ts/prisma6-sqlite/run.sh seed    # (each folder: npm install first for deepkit)
```
Probes: `deepkit/typesafety/` (compile and run-time wrong field, relation load), `go/cmd/upperprobe` (Mongo Tx), `go/cmd/uppernocgo` (CGO_ENABLED=0 with mattn and modernc).
