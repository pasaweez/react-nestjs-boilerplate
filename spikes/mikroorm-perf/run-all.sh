#!/bin/sh
# Rerun: sh run-all.sh   (needs node on PATH; seeds first if data/seed.db is older than 24h)
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname "$0")"
npm install --no-audit --no-fund >/dev/null
mkdir -p raw data; rm -f raw/run-*.json
node src/seed.mjs && node src/verify.mjs >/dev/null || exit 1
for i in 1 2 3 4 5; do uptime; node src/bench.mjs $i 1000 250; done
uptime
node src/aggregate.mjs "$(date +%F)"
