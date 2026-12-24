#!/bin/bash
# Deepkit 1.1.0 SQLite chain via `deepkit-sql migration:create/up/down`. Usage: run.sh [seed]  (TS 6.0.3 + @deepkit/type-compiler)
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname "$0")"; C=../../common; export DB_FILE=mig.sqlite
rm -rf migrations out; rm -f mig.sqlite mig.sqlite-wal mig.sqlite-shm; mkdir -p out
DK="node_modules/.bin/deepkit-sql"
step() { echo "=== $1"; shift; "$@" 2>&1 | grep -v -E '^\s*$|Type computation' | tail -${TAIL:-12}; }
rep() { python3 $C/sqlcheck.py report $DB_FILE "$1" | python3 $C/summarize.py; }
mk() { # $1 = step number; creates the diff migration and prefixes the file so ordering survives same-minute names
  step "s$1 migration:create" $DK migration:create --path database.ts
  for f in migrations/2*.ts; do [ -e "$f" ] && mv "$f" "migrations/s$1-$(basename $f)"; done; sleep 1.1; }
cp steps/s1.ts database.ts; mk 1
step "s1 migration:up" $DK migration:up --path database.ts; rep s1
[ "$1" = seed ] && python3 $C/sqlcheck.py seed $DB_FILE && rep s1-seeded
for s in 2 3 4 5; do cp steps/s$s.ts database.ts; mk $s; step "s$s migration:up" $DK migration:up --path database.ts; rep s$s; done
step "rerun up (idempotence)" $DK migration:up --path database.ts; rep rerun
step "down (rollback s5)" $DK migration:down --path database.ts; rep down5
cp steps/s8.ts database.ts; mk 8
step "s8 migration:up" $DK migration:up --path database.ts; rep s8
python3 $C/sqlcheck.py report $DB_FILE final > out/final-report.json
