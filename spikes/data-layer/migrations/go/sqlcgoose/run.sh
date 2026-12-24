#!/bin/bash
# sqlc 1.31.1 + goose (SQL migrations, hand-written) on SQLite. Usage: run.sh [seed]. Per step: goose up-by-one, sqlc generate (does sqlc parse the migration dir?)
export PATH=$PWD/../bin:$PATH
cd "$(dirname "$0")"; C=../../common; DB=mig.sqlite; rm -f $DB* ; rm -rf db
SQLC=../../../go/bin/sqlc; DSN="file:$DB?_pragma=foreign_keys(1)"
rep() { python3 $C/sqlcheck.py report $DB "$1" | python3 $C/summarize.py | sed -E 's/fks=.*dflt/dflt/'; }
g() { goose -dir migrations sqlite "$DSN" "$@" 2>&1 | grep -E "OK|FAIL|rror" | cut -c1-260; }
sg() { echo "-- sqlc generate:"; $SQLC generate 2>&1 | head -3; grep -c . db/models.go 2>/dev/null | sed 's/^/models.go lines: /'; grep -nE "Label|Name |DepthKm|MinMagnitude" db/models.go | head -4; }
g up-to 1; rep s1; sg
[ "$1" = seed ] && python3 $C/sqlcheck.py seed $DB && rep s1-seeded
for v in 2 3 4 5; do echo "== up-by-one -> $v"; g up-by-one; rep s$v; sg; done
echo "== rerun up (to 5, 6 is applied by the next line)"; g up-to 5; rep rerun5
echo "== 006 parent rebuild"; g up; rep s6; sg
echo "== down (last)"; g down; rep down6
echo "== down to 4 then 3 (roll back step 5 and 4 of the scenario)"; g down-to 4; rep down-to-4
