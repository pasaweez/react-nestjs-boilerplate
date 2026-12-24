#!/bin/bash
# MikroORM 7.2.16 SQLite chain. Usage: run.sh [seed]  (seed = insert 1,000 rows/table after step 1)
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname "$0")"; C=../../common; export DB_FILE=mig.sqlite
rm -rf migrations mig.sqlite* ; mkdir -p out
M="npx mikro-orm"
step() { echo "=== $1"; shift; "$@" 2>&1 | grep -v '^\s*$' | tail -${TAIL:-8}; }
rep() { python3 $C/sqlcheck.py report $DB_FILE "$1" | python3 $C/summarize.py; }
cp steps/s1.ts entities.ts
step "s1 create --initial" $M migration:create --initial
step "s1 up" $M migration:up; rep s1
[ "$1" = seed ] && python3 $C/sqlcheck.py seed $DB_FILE && rep s1-seeded
for s in 2 3 4 5; do
  cp steps/s$s.ts entities.ts; sleep 1.1
  step "s$s create" $M migration:create
  step "s$s up" $M migration:up; rep s$s
done
step "rerun up (idempotence)" $M migration:up; rep rerun
step "down (rollback s5)" $M migration:down; rep down5
cp steps/s8.ts entities.ts; sleep 1.1
step "s8 create (parent-table rebuild: watch_areas.radius_km default 50)" $M migration:create
step "s8 up" $M migration:up; rep s8
python3 $C/sqlcheck.py report $DB_FILE final > out/final-report.json
