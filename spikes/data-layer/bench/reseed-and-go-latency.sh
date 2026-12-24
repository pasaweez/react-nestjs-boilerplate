#!/bin/bash
# Reseed every DB (contract tests drop them), then Go latency: 5 runs x 3 DBs, 4 candidates in one process, 250 warm-up + 1000 rounds.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
D="$(cd "$(dirname "$0")/.." && pwd)"
R="$D/results-raw"; mkdir -p "$R"
for db in sqlite postgres mongodb; do
  node "$D/ts/dist/bench/main.js" seed $db kysely,drizzle,mikroorm,typeorm,prisma
  "$D/go/bin/bench" seed $db gorm,bun,sqlc,ent
done
node "$D/ts/dist/bench/main.js" verify >/dev/null 2>&1
node "$D/ts/dist/bench/verify.js" > "$R/verify-ts.txt" 2>&1
for run in 1 2 3 4 5; do
  for db in postgres mongodb sqlite; do
    "$D/go/bin/bench" latency $db gorm,bun,sqlc,ent 1000 250 "$R/go-latency-$db-$run.json" || echo "FAILED $db $run"
    echo "done $db run $run"
  done
done
echo GODONE
