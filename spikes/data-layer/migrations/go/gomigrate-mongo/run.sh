#!/bin/bash
# golang-migrate v4.20.1 (mongodb driver, built with -tags 'sqlite mongodb'). Usage: run.sh [seed]
cd "$(dirname "$0")"; M=../bin/migrate; U='mongodb://localhost:56117/mig_gm?replicaSet=rs0&directConnection=true'
chk(){ echo "--- $1"; docker exec -i mig-mongo mongosh --port 56117 --quiet --eval 'var DB="mig_gm"' --file /dev/stdin < ../../common/check.js | python3 -c "
import sys,json
r=json.loads(sys.stdin.read()); print('counts',r['counts'],'dup',r['dup_email']); print('idx',r['indexes'].get('users'),r['indexes'].get('quakes')); print('wa fields',sorted(r['fields'].get('watch_areas',{})))"; }
docker exec mig-mongo mongosh --port 56117 --quiet --eval 'db.getSiblingDB("mig_gm").dropDatabase().ok' >/dev/null; find migrations -name '*.json' -delete
for f in hand/*.up.json; do b=$(basename $f .up.json); cp hand/$b.*.json migrations/; $M -source file://migrations -database "$U" up 2>&1 | tail -3 | cut -c1-250; [ "$1" = seed ] && [ "$b" = 000001_init ] && docker exec -i mig-mongo mongosh --port 56117 --quiet --eval 'var DB="mig_gm"' --file /dev/stdin < ../../common/mongo-seed.js; chk $b; done
echo "== rerun"; $M -source file://migrations -database "$U" up 2>&1 | tail -2
echo "== down 1"; $M -source file://migrations -database "$U" down 1 2>&1 | tail -2; chk down5
