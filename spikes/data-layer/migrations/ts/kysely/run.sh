#!/bin/bash
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname "$0")"; C=../../common; export DB_FILE=mig.sqlite; rm -f mig.sqlite mig.sqlite-wal mig.sqlite-shm
rep() { python3 $C/sqlcheck.py report $DB_FILE "$1" | python3 $C/summarize.py | sed -E 's/fks=.*dflt/dflt/'; }
mg() { npx tsx migrate.ts "$@" 2>&1 | tail -3 | cut -c1-400; }
mg to 001_initial; rep s1
[ "$1" = seed ] && python3 $C/sqlcheck.py seed $DB_FILE && rep s1-seeded
for n in 002_quake_depth 003_rename_label 004_alert_sent_at_default 005_drop_min_magnitude; do echo "== $n"; mg to $n; rep $n; done
echo "== rerun latest (006 not yet applied: run with NAIVE=1 first to show the trap)"; NAIVE=1 mg latest; rep rerun-naive-006; sqlite3 $DB_FILE ".tables" | tr -s " "; echo "-- retry safe 006 after the failed naive run (leftover table present)"; mg latest; sqlite3 $DB_FILE "drop table watch_areas_new"; mg latest; rep safe-006; echo "-- rerun"; mg latest
echo "== down"; mg down; rep down5
