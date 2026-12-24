#!/bin/bash
# bun migrate v1.3.0: hand-written .up.sql/.down.sql, applied one file at a time. Usage: run.sh [seed]
cd "$(dirname "$0")"; C=../../common; B=../bin/bunmig; DB=mig.sqlite; rm -f $DB* ; find migrations -name '*.sql' -delete
rep() { python3 $C/sqlcheck.py report $DB "$1" | python3 $C/summarize.py | sed -E 's/fks=.*dflt/dflt/'; }
add() { cp hand/2026121900$1_* migrations/; $B migrations up 2>&1 | tail -2 | cut -c1-300; }
add 0001; rep s1
[ "$1" = seed ] && python3 $C/sqlcheck.py seed $DB && rep s1-seeded
for n in 0002 0003 0004 0005; do echo "== $n"; add $n; rep s$n; done
echo "== rerun"; $B migrations up 2>&1 | tail -1; rep rerun
echo "== 0006 parent rebuild"; add 0006; rep s6
echo "== rollback (last group)"; $B migrations down 2>&1 | tail -2 | cut -c1-300; rep down6
echo "== rollback again (scenario step 6: undo the drop column)"; $B migrations down 2>&1 | tail -1 | cut -c1-200; rep down5
