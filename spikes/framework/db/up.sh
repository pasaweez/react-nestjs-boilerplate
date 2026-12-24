#!/bin/sh
# Start (or reuse) the spike Postgres and load schema + seed. Port 55433.
set -e
docker inspect fw-pg >/dev/null 2>&1 || docker run -d --name fw-pg --cpus 2 -m 2g -e POSTGRES_PASSWORD=spike -e POSTGRES_DB=spike -p 55433:5432 postgres:17 >/dev/null
until docker exec fw-pg pg_isready -U postgres -d spike >/dev/null 2>&1; do sleep 1; done
sleep 2
"$(dirname "$0")/reset.sh"
