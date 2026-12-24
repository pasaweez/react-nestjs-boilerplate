#!/bin/bash
for cfg in "RAW=1 ROUTE_LIMIT=16384" "RAW=1 ROUTE_LIMIT=16384 AUTH_BODY=reserialize" "RAW=1 ROUTE_LIMIT=16384 BODYPARSER=0" "RAW=0 ROUTE_LIMIT=16384"; do
  echo "=== $cfg"; env $cfg node dist/main.js > srv.log 2>&1 & P=$!; sleep 2.5; node q2.mjs; kill $P; wait $P; echo "--- server log"; cut -c1-160 srv.log | head -4
done
