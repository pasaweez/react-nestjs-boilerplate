#!/bin/bash
# 64 callers, getById and listRecent200, 3000 ops each, 3 repeats, one candidate per process, pool default.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:/opt/homebrew/bin:$PATH MONGO_HOST=${MONGO_HOST:-localhost:56900} P8_MONGO_TX=driver
D="$(cd "$(dirname "$0")/.." && pwd)"; R="$D/results-raw"; rm -f "$R/conc.jsonl"
for rep in 1 2 3; do for db in sqlite mongodb; do for op in getById listRecent200; do for cand in mikroorm prisma prisma8; do
  echo "load $db $op $cand: $(uptime | sed 's/.*load averages*: //')" >> "$R/load.log"
  node "$D/ts/dist/bench/main.js" conc $db $cand 64 0 $op 3000 >> "$R/conc.jsonl"
done; done; done; done
echo CONCDONE
