#!/bin/bash
# RSS after 250 warm-up rounds (3 processes, median) and cold start (hyperfine, 3 warm-up, 20 runs).
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:/opt/homebrew/bin:$PATH MONGO_HOST=${MONGO_HOST:-localhost:56900} P8_MONGO_TX=driver
D="$(cd "$(dirname "$0")/.." && pwd)"; R="$D/results-raw"; rm -f "$R/rss.jsonl"
TS="node $D/ts/dist/bench/main.js"
for db in sqlite mongodb; do
  for cand in mikroorm prisma prisma8; do
    echo "load $db $cand: $(uptime | sed 's/.*load averages*: //')" >> "$R/load.log"
    for i in 1 2 3; do echo "{\"i\":$i,\"r\":$($TS rss $db $cand)}" >> "$R/rss.jsonl"; done
    hyperfine -N --warmup 3 --runs 20 --export-json "$R/cold-$db-$cand.json" "$TS cold $db $cand" >/dev/null 2>&1
  done
done
echo SECDONE
