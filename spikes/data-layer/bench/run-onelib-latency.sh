#!/bin/bash
# One-library comparison: 5 runs x 2 DBs, 250 warm-up + 1000 measured rounds, candidates interleaved in ONE process (rotated start).
# TS: mikroorm, prisma (7 on SQLite, 6.19 on Mongo), prisma6sqlite (SQLite only), deepkit. Go: upperdb, with sqlc and gorm in the same process as a reference.
# Prereq: Mongo rs0 on $MONGO_HOST (default localhost:56600 here), seeded (see README). Load average is logged before each run.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:/opt/homebrew/bin:$PATH
export MONGO_HOST=${MONGO_HOST:-localhost:56600}
D="$(cd "$(dirname "$0")/.." && pwd)"; R="$D/results-raw"; mkdir -p "$R"
for run in 1 2 3 4 5; do
  for db in sqlite mongodb; do
    echo "load $db run $run: $(uptime | sed 's/.*load averages*: //')" >> "$R/onelib-load.log"
    if [ $db = sqlite ]; then TSC=mikroorm,prisma,prisma6sqlite,deepkit; else TSC=mikroorm,prisma,deepkit; fi
    node "$D/ts/dist/bench/main.js" latency $db $TSC 1000 250 "$R/onelib-ts-latency-$db-$run.json" || echo "FAILED ts $db $run"
    "$D/go/bin/bench" latency $db upperdb,sqlc,gorm 1000 250 "$R/onelib-go-latency-$db-$run.json" || echo "FAILED go $db $run"
    echo "done $db run $run"
  done
done
echo "load end: $(uptime | sed 's/.*load averages*: //')" >> "$R/onelib-load.log"
echo ALLDONE
