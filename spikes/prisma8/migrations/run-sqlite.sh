#!/bin/bash
# Prisma 8 rc migration scenario on SQLite (7 steps + step 8), 1,000 rows per table seeded after step 1.
# Run from anywhere. Writes migrations/out-sqlite.log. Project lives in p8/mig-sqlite (inside p8 so it resolves p8/node_modules).
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH PRISMA_DISABLE_TELEMETRY=1 DO_NOT_TRACK=1
M="$(cd "$(dirname "$0")" && pwd)"; P="$M/../p8/mig-sqlite"; cd "$P"
export DATABASE_URL="$P/mig.db"; pr(){ npx prisma "$@" --no-interactive; }
rm -rf migrations mig.db* src/prisma/contract.json src/prisma/contract.d.ts
chk(){ python3 -I "$M/common/sqlcheck.py" report "$DATABASE_URL" "$1" | python3 -I "$M/summ.py"; }
step(){ # $1 label  $2 contract file  $3.. plan flags
  local label=$1 file=$2; shift 2
  echo "=== $label"; cp "$M/sqlite/$file" src/prisma/contract.prisma
  pr contract emit 2>&1 | grep -E "✘|why|Emitted" | head -5
  echo "--- plan $*"; pr migration plan --name "$label" "$@" 2>&1 | grep -v "^$" | grep -v "agent skills" | head -30; echo "plan exit=${PIPESTATUS[0]}"
}
mig(){ echo "--- db migrate"; pr db migrate 2>&1 | grep -v "^$" | grep -v "agent skills" | head -30; echo "migrate exit=${PIPESTATUS[0]}"; }
step s1-init s1.prisma; mig; python3 -I "$M/common/sqlcheck.py" seed "$DATABASE_URL"; chk after-seed
step s2-add-depth s2.prisma; mig; chk s2
step s3-rename-NOFLAG s3.prisma; mig; chk s3-noflag
step s3-rename s3.prisma --rename WatchArea.name:WatchArea.label; mig; chk s3
step s4-sent-at-default s4.prisma; mig; chk s4
step s5-drop-minmag-NOFLAG s5.prisma; mig; chk s5-noflag
step s5-drop-minmag s5.prisma --delete WatchArea.minMagnitude; mig; chk s5
echo "=== s6 rollback of step 5 (plan --to <s5 dir>^)"; D5=$(ls migrations/app | grep s5_drop_minmag$ | head -1); echo "dir=$D5"
pr migration plan --name s6-rollback-s5 --to "${D5}^" 2>&1 | grep -v "^$" | grep -v "agent skills" | head -30; echo "plan exit=${PIPESTATUS[0]}"; mig; chk s6-after-plain-migrate
echo "--- db migrate --to ${D5}^  (apply the rollback edge)"; pr db migrate --to "${D5}^" 2>&1 | grep -v "^$" | grep -v "agent skills" | head -20; echo "migrate exit=${PIPESTATUS[0]}"; chk s6-rolled-back
echo "--- sample row after rollback"; sqlite3 "$DATABASE_URL" "select id,label,min_magnitude from watch_areas limit 2"
echo "--- db migrate (re-apply s5 forward)"; mig; chk s6b-forward-again
echo "=== s7 rerun"; mig; chk s7
step s8-parent-rebuild s8.prisma; mig; chk s8
echo "=== status/log"; pr migration status 2>&1 | grep -v "^$" | head -20; ls migrations/app
