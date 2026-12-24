#!/bin/sh
# Drop and recreate schema and seed (identical data shape for every candidate; random values differ per reset).
set -e
D="$(dirname "$0")"
docker exec -i fw-pg psql -q -v ON_ERROR_STOP=1 -U postgres -d spike < "$D/schema.sql"
docker exec -i fw-pg psql -q -v ON_ERROR_STOP=1 -U postgres -d spike < "$D/seed.sql"
