#!/bin/bash
# Prisma 8 rc migration scenario on MongoDB (same steps), 1,000 docs per collection seeded after step 1. Needs container p8-mongo on 56900.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH PRISMA_DISABLE_TELEMETRY=1 DO_NOT_TRACK=1
M="$(cd "$(dirname "$0")" && pwd)"; P="$M/../p8/mig-mongo"; cd "$P"
export DATABASE_URL="mongodb://localhost:56900/mig_p8?replicaSet=rs0"
pr(){ npx prisma "$@" --no-interactive; }
rm -rf migrations src/prisma/contract.json src/prisma/contract.d.ts
docker exec p8-mongo mongosh --port 56900 --quiet --eval 'db.getSiblingDB("mig_p8").dropDatabase().ok' >/dev/null
msh(){ docker exec -i p8-mongo mongosh --port 56900 --quiet --eval "var DB=\"mig_p8\"; var LABEL=\"${2:-name}\"" --file /dev/stdin < "$1"; }
chk(){ echo " [$1]"; msh "$M/common/check.js" | python3 -I "$M/summ-mongo.py"; msh "$M/common/mongo-probe.js" | python3 -I "$M/summ-mongo.py"; }
step(){ local label=$1 file=$2; shift 2
  echo "=== $label"; cp "$M/mongo/$file" src/prisma/contract.prisma
  pr contract emit 2>&1 | grep -E "✘|why|Emitted" | head -5
  echo "--- plan $*"; pr migration plan --name "$label" "$@" 2>&1 | grep -v "^$" | grep -v "agent skills" | head -30; echo "plan exit=${PIPESTATUS[0]}"; }
mig(){ echo "--- db migrate $*"; pr db migrate "$@" 2>&1 | grep -v "^$" | grep -v "agent skills" | head -30; echo "migrate exit=${PIPESTATUS[0]}"; }
step s1-init s1.prisma; mig; msh "$M/common/mongo-seed8.js" name; chk after-seed
step s2-add-depth s2.prisma; mig; chk s2
step s3-rename-NOFLAG s3.prisma; mig; chk s3-noflag
step s3-rename s3.prisma --rename WatchArea.name:WatchArea.label; mig; chk s3
step s4-sent-at-onCreate s4.prisma; mig; chk s4
step s5-drop-minmag-NOFLAG s5.prisma; mig; chk s5-noflag
step s5-drop-minmag s5.prisma --delete WatchArea.minMagnitude; mig; chk s5
echo "=== s6 rollback of step 5"; D5=$(ls migrations/app | grep s5_drop_minmag$ | head -1); echo "dir=$D5"
pr migration plan --name s6-rollback-s5 --to "${D5}^" 2>&1 | grep -v "^$" | grep -v "agent skills" | head -30; echo "plan exit=${PIPESTATUS[0]}"
mig --to "${D5}^"; chk s6-rolled-back
echo "--- sample doc after rollback"; docker exec p8-mongo mongosh --port 56900 --quiet mig_p8 --eval 'printjson(db.watch_areas.findOne({}, {minMagnitude:1,label:1}))'
mig; chk s6b-forward-again
echo "=== s7 rerun"; mig; chk s7
step s8-default-on-radius s8.prisma; mig; chk s8
echo "=== status"; pr migration status 2>&1 | grep -v "^$" | head -24
