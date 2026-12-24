#!/bin/bash
# Run from go/. Produces ../results-raw/typesafety-go.txt. Restores files after each probe.
cd "$(dirname "$0")/.." || exit 1
OUT=../results-raw/typesafety-go.txt; : > $OUT
cp internal/entrepo/entrepo.go /tmp/entrepo.bak
sed -i '' 's/user.ID(id)/user.Emial(id)/' internal/entrepo/entrepo.go
echo "== ent: user.Emial" >> $OUT; go build ./internal/entrepo 2>&1 | head -5 >> $OUT
cp /tmp/entrepo.bak internal/entrepo/entrepo.go
cp sqlc/queries.sql /tmp/queries.bak
printf '\n-- name: Bad :one\nSELECT emial FROM users;\n' >> sqlc/queries.sql
echo "== sqlc: SELECT emial" >> $OUT; (cd sqlc && ../bin/sqlc generate 2>&1 | head -5 >> ../$OUT)
cp /tmp/queries.bak sqlc/queries.sql
cp internal/gormrepo/gormrepo.go /tmp/gormrepo.bak
sed -i '' 's/Where("id = ?", id)/Where("emial = ?", id)/' internal/gormrepo/gormrepo.go
echo "== gorm: Where(\"emial = ?\") build" >> $OUT; go build ./internal/gormrepo 2>&1 | head -3 >> $OUT; echo "(exit $?) compiled" >> $OUT
echo "== gorm runtime" >> $OUT; go run ./typesafety/gormrt >> $OUT 2>&1
cp /tmp/gormrepo.bak internal/gormrepo/gormrepo.go
cd sqlc && ../bin/sqlc generate && cd .. && git status --short . | head
