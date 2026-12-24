#!/bin/bash
# Lines per file at the pre-Alert baseline commit (switch-test numbers). Usage: bench/count-lines.sh [rev]
REV=${1:-472cddb}
R=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
P=spikes/data-layer
wc1() { for f in "$@"; do printf "%5d  %s\n" "$(git -C "$R" show "$REV:$P/$f" | wc -l)" "$f"; done; }
for g in \
 "SHARED-TS ts/src/shared/domain.ts ts/src/shared/contract.ts" \
 "kysely-shared ts/src/kysely/common.ts" "kysely-postgres ts/src/kysely/postgres.ts" "kysely-sqlite ts/src/kysely/sqlite.ts" "kysely-glue ts/src/kysely/index.ts" \
 "drizzle-postgres ts/src/drizzle/postgres.ts" "drizzle-sqlite ts/src/drizzle/sqlite.ts" "drizzle-glue ts/src/drizzle/index.ts" \
 "mongo-driver-adapter(kysely+drizzle) ts/src/mongo/raw-mongo.ts" \
 "mikroorm-sql-entities ts/src/mikroorm/entities.sql.ts" "mikroorm-mongo-entities ts/src/mikroorm/entities.mongo.ts" "mikroorm-repos-shared ts/src/mikroorm/common.ts" "mikroorm-config ts/src/mikroorm/index.ts" \
 "typeorm-sql-entities ts/src/typeorm/entities.sql.ts" "typeorm-sql-repos(pg+sqlite) ts/src/typeorm/common.sql.ts" "typeorm-mongo(entities+repos) ts/src/typeorm/mongo.ts" "typeorm-config ts/src/typeorm/index.ts" \
 "prisma-schema-postgres ts/prisma/postgres.prisma" "prisma-schema-sqlite ts/prisma/sqlite.prisma" "prisma-schema-mongodb ts/prisma/mongodb.prisma" "prisma-repos-shared ts/src/prisma/common.ts" "prisma-config+open ts/src/prisma/index.ts ts/prisma/postgres.config.ts ts/prisma/sqlite.config.ts ts/scripts/postbuild.sh" \
 "SHARED-GO go/internal/domain/domain.go go/internal/contract/contract.go" \
 "mongo-driver-adapter(all Go) go/internal/mongorepo/mongorepo.go" \
 "gorm-repos(pg+sqlite) go/internal/gormrepo/gormrepo.go" "gorm-open go/internal/gormrepo/open.go" \
 "bun-repos(pg+sqlite) go/internal/bunrepo/bunrepo.go" "bun-open go/internal/bunrepo/open.go" \
 "sqlc-postgres-repo go/internal/sqlcrepo/pg.go" "sqlc-sqlite-repo go/internal/sqlcrepo/sqlite.go" "sqlc-open go/internal/sqlcrepo/open.go" "sqlc-sql go/sqlc/queries.sql go/sqlc/schema.pg.sql go/sqlc/schema.sqlite.sql go/sqlc/sqlc.yaml" \
 "ent-repos(pg+sqlite) go/internal/entrepo/entrepo.go" "ent-open go/internal/entrepo/open.go" "ent-schema go/ent/schema/schema.go" ; do
  set -- $g; name=$1; shift
  files=(); for f in "$@"; do files+=("${f#*/}"); done
  tot=0; for f in "$@"; do n=$(git -C "$R" show "$REV:$P/$f" | wc -l); tot=$((tot+n)); done
  printf "%-42s %4d lines in %d file(s)\n" "$name" "$tot" "$#"
done
