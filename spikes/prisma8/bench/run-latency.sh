#!/bin/bash
# Prisma 8 spike: 5 runs x 2 DBs, 250 warm-up + 1000 measured rounds, candidates interleaved in ONE process (rotated start).
# sqlite: mikroorm, prisma (=7.10.1 better-sqlite3), prisma8 (rc.29 on node:sqlite, WAL+NORMAL equalised). mongodb: mikroorm, prisma (=6.19.3), prisma8 (tx cell = raw driver session).
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:/opt/homebrew/bin:$PATH
export MONGO_HOST=${MONGO_HOST:-localhost:56900} P8_MONGO_TX=driver
D="$(cd "$(dirname "$0")/.." && pwd)"; R="$D/results-raw"; mkdir -p "$R"
for run in 1 2 3 4 5; do
  for db in sqlite mongodb; do
    echo "load $db run $run: $(uptime | sed 's/.*load averages*: //')" >> "$R/load.log"
    node "$D/ts/dist/bench/main.js" latency $db mikroorm,prisma,prisma8 1000 250 "$R/latency-$db-$run.json" || echo "FAILED $db $run"
    echo "done $db run $run"
  done
done
echo "load end: $(uptime | sed 's/.*load averages*: //')" >> "$R/load.log"
echo ALLDONE
