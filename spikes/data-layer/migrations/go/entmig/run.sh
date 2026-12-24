#!/bin/bash
# ent 0.14.6 versioned migrations (Atlas library, goose format) applied with goose CLI. Usage: run.sh [seed]  FK=0 to run goose without FK enforcement
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PWD/../bin:$PATH GOFLAGS=-mod=mod
cd "$(dirname "$0")"; C=../../common; DB=mig.sqlite; FK=${FK:-1}
rm -rf migrations mig.sqlite* ; mkdir migrations
DSN="file:$DB?_pragma=foreign_keys($FK)"
rep() { python3 $C/sqlcheck.py report $DB "$1" | python3 $C/summarize.py | sed -E 's/fks=.*dflt/dflt/'; }
gen() { cp steps/s$1.go.txt ent/schema/schema.go; echo "== diff s$1 ($2)"; (cd ent && go generate ./... 2>&1 | tail -2); go run ./cmd/diff $2 2>&1 | tail -3; }
notx() { f=$(ls migrations/*_$1.sql); sed -i.bak "1s/^/-- +goose NO TRANSACTION\n/" $f; rm -f $f.bak; go run ./cmd/hash; echo "(added line: -- +goose NO TRANSACTION to $1, re-hashed)"; }
up() { goose -dir migrations sqlite "$DSN" up 2>&1 | grep -E "OK|FAIL|rror|constraint" | cut -c1-300; }
gen 1 init; up; rep s1
[ "$1" = seed ] && python3 $C/sqlcheck.py seed $DB && rep s1-seeded
gen 2 depth; up; rep s2
gen 3 rename; echo "-- generated:"; tail -n +1 migrations/*_rename.sql | grep -v '^--' | cut -c1-220
if [ "$RENAME" = hand ]; then python3 - <<'PY'
import glob; p=glob.glob("migrations/*_rename.sql")[0]
open(p,"w").write("-- +goose Up\nALTER TABLE `watch_areas` RENAME COLUMN `name` TO `label`;\n\n-- +goose Down\nALTER TABLE `watch_areas` RENAME COLUMN `label` TO `name`;\n")
PY
echo "(hand-edited: without a re-hash the next diff fails with: validating migration directory: checksum mismatch)"; go run ./cmd/diff precheck 2>&1 | tail -2; go run ./cmd/hash; fi
up; rep s3
gen 4 sentat; echo "-- generated:"; grep -v '^--' migrations/*_sentat.sql | cut -c1-260; up; rep s4
gen 5 dropcol; [ -z "$(ls migrations/*_dropcol.sql 2>/dev/null)" ] && { echo "!! default options: NO migration file produced for the dropped column (ent ignores drops unless WithDropColumn)"; DROP=1 go run ./cmd/diff dropcol 2>&1 | tail -2; }; echo "-- generated:"; grep -v '^--' migrations/*_dropcol.sql | head -12 | cut -c1-260; up; rep s5-as-generated; notx dropcol; up; rep s5
echo "== rerun up"; up; rep rerun
gen 8 parentrebuild; up; rep s8-as-generated; notx parentrebuild; up; rep s8
echo "== down"; goose -dir migrations sqlite "$DSN" down 2>&1 | grep -E "OK|FAIL|rror" | cut -c1-300; rep down-last
