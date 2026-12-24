#!/bin/bash
# Prisma 6.19.3 SQLite chain. Usage: run.sh [seed]. Generated SQL is applied as generated (RENAME=hand to hand-edit step 3).
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname "$0")"; C=../../common; export DB_FILE=mig.sqlite; rm -rf prisma migrations mig.sqlite mig.sqlite-journal
rep() { python3 $C/sqlcheck.py report $DB_FILE "$1" | python3 $C/summarize.py | sed -E 's/fks=.*dflt/dflt/'; }
gen() { cp steps/s$1.prisma schema.prisma; echo "== create-only s$1"; python3 $C/ptyrun.py "continue|Are you sure|\\(y/N\\)|\\(Y/n\\)=>y,ENTER" -- node ../node_modules/prisma6/build/index.js migrate dev --create-only --name $2 2>&1 | grep -vE "^(Prisma schema|Datasource|$)" | tail -${TAIL:-6} | cut -c1-300; sleep 3; }
dep() { node ../node_modules/prisma6/build/index.js migrate deploy 2>&1 | grep -E "applied|rror|Applying|fail|constraint|No pending" | cut -c1-300; }
gen 1 init; dep; rep s1
[ "$1" = seed ] && python3 $C/sqlcheck.py seed $DB_FILE && rep s1-seeded
gen 2 depth; dep; rep s2
gen 3 rename; echo "-- generated SQL for rename:"; cat migrations/*_rename/migration.sql | cut -c1-200
if [ "$RENAME" = hand ]; then python3 - <<'PY'
import glob; p=glob.glob("migrations/*_rename/migration.sql")[0]
open(p,"w").write('-- hand-written: rename keeps data\nALTER TABLE "watch_areas" RENAME COLUMN "name" TO "label";\n')
PY
fi
dep; rep s3
gen 4 sentat; echo "-- generated SQL:"; cat migrations/*_sentat/migration.sql | cut -c1-200; dep; rep s4
gen 5 dropcol; echo "-- generated SQL:"; cat migrations/*_dropcol/migration.sql | cut -c1-200; dep; rep s5
echo "== rerun deploy"; dep; rep rerun
gen 8 parentrebuild; dep; rep s8
echo "== status"; node ../node_modules/prisma6/build/index.js migrate status 2>&1 | tail -3
