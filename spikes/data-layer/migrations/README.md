# data-layer migrations spikes

Scenario: `common/SCENARIO.md`. Tool-neutral checks: `common/sqlcheck.py` (seed, report: counts, `PRAGMA foreign_key_check`, FKs, indexes, checksum), `common/check.js` and `common/mongo-seed.js` (mongosh). `common/ptyrun.py` answers interactive prompts (drizzle-kit rename, prisma confirm).

Setup (one time): `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH`; `cd ts && npm install && npm rebuild better-sqlite3`; `cd go && GOBIN=$PWD/bin go install github.com/pressly/goose/v3/cmd/goose@latest && GOFLAGS= go install -tags 'sqlite mongodb' github.com/golang-migrate/migrate/v4/cmd/migrate@latest`.
Mongo (single-node replica set on 56117): `docker run -d --name mig-mongo -p 56117:56117 mongo:7 mongod --replSet rs0 --bind_ip_all --port 56117`, then `docker exec mig-mongo mongosh --port 56117 --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:56117"}]})'`.

Each folder has a `run.sh` (pass `seed` to load 1,000 rows per table after step 1):
- `ts/mikroorm/run.sh`, `ts/mikroorm-mongo/run.sh`
- `ts/kysely/run.sh`, `ts/migrate-mongo/run.sh` (Mongo for Kysely/Drizzle stacks)
- `ts/drizzle/run.sh` (parent rebuild step ends with the failure; `migrate-runtime.ts` prints the real error)
- `ts/prisma7/run.sh` (`RENAME=hand` applies a hand-edited rename), `ts/prisma6-mongo/run.sh`
- `go/entmig/run.sh` (`RENAME=hand`), `go/sqlcgoose/run.sh`, `go/bunmig/run.sh` (needs `go build -o bin/bunmig ./cmd/bunmig`), `go/gormrun/run.sh seed explicit` (needs `go build -o bin/gormmig ./cmd/gormmig`; `FK=0` turns FK enforcement off), `go/gomigrate-mongo/run.sh`
- `go/drivers/run.sh` (contract suite under three SQLite drivers; `cmd/sqlitever` is the static-image smoke test)

Step 8 in several scripts is the extra "parent table rebuild" (radius_km default 50) that the brief's step 4 does not cover: alerts is a child, watch_areas is a parent of alerts.
