#!/bin/bash
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname "$0")"; ls migrations | grep -q . && find migrations -name '*.js' -delete
chk(){ echo "--- $1"; docker exec -i mig-mongo mongosh --port 56117 --quiet --eval 'var DB="mig_mm"' --file /dev/stdin < ../../common/check.js | python3 -c "
import sys,json
r=json.loads(sys.stdin.read()); print('counts',r['counts'],'dup',r['dup_email']); print('wa fields',sorted(r['fields'].get('watch_areas',{})))"; }
docker exec mig-mongo mongosh --port 56117 --quiet --eval 'db.getSiblingDB("mig_mm").dropDatabase().ok' >/dev/null
for f in hand/*.js; do cp $f migrations/; npx migrate-mongo up 2>&1 | grep -E "MIGRATED|ERROR|rror" ; [ "$1" = seed ] && [ "$f" = "hand/20261219140001-init.js" ] && docker exec -i mig-mongo mongosh --port 56117 --quiet --eval 'var DB="mig_mm"' --file /dev/stdin < ../../common/mongo-seed.js; chk $f; done
echo "== rerun"; npx migrate-mongo up 2>&1 | tail -2; echo "== down"; npx migrate-mongo down 2>&1 | grep -E "MIGRATED|ERROR"; chk down5; npx migrate-mongo status 2>&1 | tail -8
