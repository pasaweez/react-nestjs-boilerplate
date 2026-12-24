#!/bin/bash
# RSS after 250 warm-up rounds (3 processes, median) and cold start (hyperfine, 3 warm-up, 20 runs) for the one-library candidates.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:/opt/homebrew/bin:$PATH MONGO_HOST=${MONGO_HOST:-localhost:56600}
D="$(cd "$(dirname "$0")/.." && pwd)"; R="$D/results-raw"; rm -f "$R/onelib-rss.jsonl"
TS="node $D/ts/dist/bench/main.js"; GO="$D/go/bin/bench"
for db in sqlite mongodb; do
  for cand in mikroorm prisma deepkit $([ $db = sqlite ] && echo prisma6sqlite); do
    for i in 1 2 3; do echo "{\"i\":$i,\"r\":$($TS rss $db $cand)}" >> "$R/onelib-rss.jsonl"; done
    hyperfine -N --warmup 3 --runs 20 --export-json "$R/onelib-cold-ts-$db-$cand.json" "$TS cold $db $cand" >/dev/null 2>&1
  done
  for cand in upperdb sqlc; do
    for i in 1 2 3; do echo "{\"i\":$i,\"r\":$($GO rss $db $cand)}" >> "$R/onelib-rss.jsonl"; done
    hyperfine -N --warmup 3 --runs 20 --export-json "$R/onelib-cold-go-$db-$cand.json" "$GO cold $db $cand" >/dev/null 2>&1
  done
done
echo SECDONE
