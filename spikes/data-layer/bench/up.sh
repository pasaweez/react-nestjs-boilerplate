#!/bin/bash
# Start Postgres 17 and Mongo 7 (single-node replica set). Usage: bench/up.sh
set -e
D="$(cd "$(dirname "$0")" && pwd)"
docker compose -f "$D/compose.yml" up -d
for i in $(seq 1 60); do docker exec dl-pg pg_isready -U dl >/dev/null 2>&1 && break; sleep 1; done
for i in $(seq 1 60); do docker exec dl-mongo mongosh --quiet --eval 'db.runCommand({ping:1}).ok' >/dev/null 2>&1 && break; sleep 1; done
# The member host must be reachable from the Mac, so it is localhost:27017 (port is published 1:1).
docker exec dl-mongo mongosh --quiet --eval 'try{rs.status().ok}catch(e){rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})}'
for i in $(seq 1 30); do docker exec dl-mongo mongosh --quiet --eval 'db.hello().isWritablePrimary' 2>/dev/null | grep -q true && break; sleep 1; done
docker exec dl-pg psql -U dl -c 'select version()' | sed -n 3p
docker exec dl-mongo mongosh --quiet --eval 'db.version()'
