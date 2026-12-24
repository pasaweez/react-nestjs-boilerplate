#!/bin/bash
# Prisma 6.19.3 on Mongo: migrate is unsupported, db push is the only workflow.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH DATABASE_URL='mongodb://localhost:56117/mig_prisma?replicaSet=rs0&directConnection=true'
cd "$(dirname "$0")"; P6="node ../node_modules/prisma6/build/index.js"
chk(){ docker exec -i mig-mongo mongosh --port 56117 --quiet --eval 'var DB="mig_prisma"' --file /dev/stdin < ../../common/check.js | python3 -c "
import sys,json; r=json.loads(sys.stdin.read()); print('counts',r['counts']); print('idx',{c:i for c,i in r['indexes'].items()}); print('watch_areas fields',sorted(r['fields'].get('watch_areas',{})), 'dup', r['dup_email'])"; }
docker exec mig-mongo mongosh --port 56117 --quiet --eval 'db.getSiblingDB("mig_prisma").dropDatabase().ok' >/dev/null
echo "--- migrate dev on mongodb:"; $P6 migrate dev --name init 2>&1 | grep -vE "^$" | tail -4 | cut -c1-250
echo "--- db push (empty)"; $P6 db push --skip-generate 2>&1 | tail -2; chk
echo "--- seed"; docker exec -i mig-mongo mongosh --port 56117 --quiet --eval 'var DB="mig_prisma"' --file /dev/stdin < ../../common/mongo-seed.js
python3 - <<'PY'
s=open("schema.prisma").read()
open("s2.prisma","w").write(s.replace("  lon   Float\n  @@index([time])","  lon   Float\n  depthKm Float?\n  @@index([time])"))
open("s3.prisma","w").write(s.replace("  name         String","  label        String"))
open("s5.prisma","w").write(s.replace("  minMagnitude Float\n",""))
PY
for n in 2 3 5; do echo "--- db push s$n"; $P6 db push --skip-generate --schema s$n.prisma 2>&1 | grep -vE "^$|Prisma schema|Datasource|Environment" | tail -4 | cut -c1-250; chk; done
echo "--- data-loss flag"; $P6 db push --skip-generate --schema s3.prisma --accept-data-loss 2>&1 | tail -2 | cut -c1-200; chk
