#!/bin/bash
# Concurrency (16/64 callers, default pool vs 10), RSS after warm-up, cold start (hyperfine). TS and Go.
# Raw output: results-raw/{conc,rss,cold}-<lang>.jsonl and results-raw/cold-<lang>-<db>-<cand>.json
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
D="$(cd "$(dirname "$0")/.." && pwd)"
R="$D/results-raw"; mkdir -p "$R"
TS="node $D/ts/dist/bench/main.js"
GO="$D/go/bin/bench"
TSC="kysely drizzle mikroorm typeorm prisma"
GOC="gorm bun sqlc ent"
DBS="postgres mongodb sqlite"
RUNS=${RUNS:-5}
TOTAL=${TOTAL:-6000}

for run in $(seq 1 $RUNS); do
  for db in $DBS; do
    for cand in $TSC; do
      for callers in 16 64; do
        for pool in 0 10; do
          [ "$db" = sqlite ] && [ "$pool" = 10 ] && continue   # SQLite via better-sqlite3 is one connection; pool does not apply
          for op in getById listRecent200; do
            echo "{\"run\":$run,\"r\":$($TS conc $db $cand $callers $pool $op $TOTAL)}" >> "$R/conc-ts.jsonl"
          done
        done
      done
    done
    for cand in $GOC; do
      for callers in 16 64; do
        for pool in 0 10; do
          for op in getById listRecent200; do
            echo "{\"run\":$run,\"r\":$($GO conc $db $cand $callers $pool $op $TOTAL)}" >> "$R/conc-go.jsonl"
          done
        done
      done
    done
  done
  echo "conc run $run done"
done

for db in $DBS; do
  for cand in $TSC; do
    for i in 1 2 3; do echo "{\"i\":$i,\"r\":$($TS rss $db $cand)}" >> "$R/rss-ts.jsonl"; done
    hyperfine -N --warmup 3 --runs 20 --export-json "$R/cold-ts-$db-$cand.json" "node $D/ts/dist/bench/main.js cold $db $cand" >/dev/null 2>&1
  done
  for cand in $GOC; do
    for i in 1 2 3; do echo "{\"i\":$i,\"r\":$($GO rss $db $cand)}" >> "$R/rss-go.jsonl"; done
    hyperfine -N --warmup 3 --runs 20 --export-json "$R/cold-go-$db-$cand.json" "$GO cold $db $cand" >/dev/null 2>&1
  done
  echo "rss/cold $db done"
done
echo SECDONE
