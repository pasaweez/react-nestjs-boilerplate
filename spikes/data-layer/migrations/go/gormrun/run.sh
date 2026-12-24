#!/bin/bash
# GORM AutoMigrate chain. Usage: run.sh [seed] [explicit]  (explicit = use Migrator().RenameColumn/DropColumn for steps 3 and 5)
cd "$(dirname "$0")"; C=../../common; B=../bin/gormmig; DB=mig.sqlite; rm -f $DB*; X=""; SEED=""
for a in "$@"; do [ "$a" = explicit ] && X=explicit; [ "$a" = seed ] && SEED=1; done
rep() { python3 $C/sqlcheck.py report $DB "$1" | python3 $C/summarize.py | sed -E 's/fks=.*dflt/dflt/'; }
$B 1; rep s1
[ -n "$SEED" ] && python3 $C/sqlcheck.py seed $DB && rep s1-seeded
for s in 2 3 4 5; do echo "== step $s"; $B $s $X; rep s$s; done
echo "== rerun all (idempotence)"; for s in 2 3 4 5; do $B $s $X; done; rep rerun
echo "== parent default (step 8)"; $B 8; rep s8
sqlite3 $DB ".schema watch_areas" | head -3 | cut -c1-300
