#!/bin/bash
# Fetches the primary-source files quoted in docs/research/sources/data-layer-migrations.md into /tmp/mig-src (untrusted data, never executed).
mkdir -p /tmp/mig-src && cd /tmp/mig-src || exit 1
fx() { curl -sSfL --max-time 40 -o "$1" "$2" || echo "FAIL $1 $2"; }
fx sqlite-alter.html https://www.sqlite.org/lang_altertable.html
fx sqlite-fk.html https://www.sqlite.org/foreignkeys.html
fx sqlc-ddl.md https://raw.githubusercontent.com/sqlc-dev/sqlc/main/docs/howto/ddl.md
fx goose-readme.md https://raw.githubusercontent.com/pressly/goose/master/README.md
fx gm-mongo.md https://raw.githubusercontent.com/golang-migrate/migrate/master/database/mongodb/README.md
fx gm-readme.md https://raw.githubusercontent.com/golang-migrate/migrate/master/README.md
fx gm-sqlite.md https://raw.githubusercontent.com/golang-migrate/migrate/master/database/sqlite/README.md
fx gm-migrations.md https://raw.githubusercontent.com/golang-migrate/migrate/master/MIGRATIONS.md
fx mattn.md https://raw.githubusercontent.com/mattn/go-sqlite3/master/README.md
fx ncruces.md https://raw.githubusercontent.com/ncruces/go-sqlite3/main/README.md
fx modernc.md https://gitlab.com/cznic/sqlite/-/raw/master/README.md
fx kysely-migrator.ts https://raw.githubusercontent.com/kysely-org/kysely/master/src/migration/migrator.ts
fx kysely-sqlite-adapter.ts https://raw.githubusercontent.com/kysely-org/kysely/master/src/dialect/sqlite/sqlite-adapter.ts
ls -la | awk '{print $5,$9}'
