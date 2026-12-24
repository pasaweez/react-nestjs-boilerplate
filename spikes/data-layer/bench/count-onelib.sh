#!/bin/bash
# Per-DB code (SQLite vs Mongo) for each one-library candidate. Run from anywhere. Method:
#  - "per-DB file" = a file that exists only for one DB (entities, schema, config): all its lines count.
#  - "glue file" = one file with branches: lines that name sqlite or mongo (and not postgres), counted with grep. Postgres lines are ignored.
#  - repos / shared structs: lines that differ between the DBs = 0 by construction (the file is imported by both).
D="$(cd "$(dirname "$0")/.." && pwd)"
g() { grep -v -i postgres "$1" | grep -c -i -E 'sqlite|mongo'; }
w() { wc -l < "$1" | tr -d ' '; }
echo "mikroorm  per-DB files: entities.sql.ts $(w $D/ts/src/mikroorm/entities.sql.ts), entities.mongo.ts $(w $D/ts/src/mikroorm/entities.mongo.ts); glue index.ts $(g $D/ts/src/mikroorm/index.ts) lines; repos common.ts $(w $D/ts/src/mikroorm/common.ts) shared (takes an idOf callback)"
echo "prisma7+6 per-DB files: sqlite.prisma $(w $D/ts/prisma/sqlite.prisma), mongodb.prisma $(w $D/ts/prisma/mongodb.prisma), sqlite.config.ts $(w $D/ts/prisma/sqlite.config.ts), postbuild.sh $(w $D/ts/scripts/postbuild.sh); glue index.ts $(g $D/ts/src/prisma/index.ts) lines; repos common.ts $(w $D/ts/src/prisma/common.ts) shared (client cast to unknown)"
echo "prisma6   per-DB files: sqlite6.prisma $(w $D/ts/prisma/sqlite6.prisma), mongodb.prisma $(w $D/ts/prisma/mongodb.prisma); glue index6sqlite.ts $(w $D/ts/src/prisma/index6sqlite.ts) (one DB per file) + index.ts mongo branch"
echo "deepkit   per-DB files: none; entities.ts $(w $D/deepkit/src/entities.ts) shared; glue index.ts $(g $D/deepkit/src/index.ts) lines of $(w $D/deepkit/src/index.ts); repos in the same file, shared"
echo "upperdb   per-DB files: none; upperrepo.go $(w $D/go/internal/upperrepo/upperrepo.go) shared; glue open.go $(w $D/go/internal/upperrepo/open.go) lines of which DB-specific: $(g $D/go/internal/upperrepo/open.go) naming a DB, plus Mongo tx repos $(awk '/^func mongoTxRepos/,0' $D/go/internal/upperrepo/open.go | wc -l | tr -d ' ') lines and SQLite DDL $(awk '/^var sqliteDDL/,/^}/' $D/go/internal/upperrepo/open.go | wc -l | tr -d ' ') lines"
