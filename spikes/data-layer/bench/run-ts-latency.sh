#!/bin/bash
# 5 runs x 3 DBs. All 5 TS candidates share one process per run (interleaved, rotated start). 250 warm-up rounds, 1000 measured.
# Prereq: bench/up.sh, `npm run build` in ts/, seed (see README). Raw output: results-raw/ts-latency-<db>-<run>.json
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
D="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$D/results-raw"
for run in 1 2 3 4 5; do
  for db in postgres mongodb sqlite; do
    node "$D/ts/dist/bench/main.js" latency $db kysely,drizzle,mikroorm,typeorm,prisma 1000 250 "$D/results-raw/ts-latency-$db-$run.json" || echo "FAILED $db $run"
    echo "done $db run $run"
  done
done
echo ALLDONE
