#!/bin/bash
# usage: bench/bench.sh  (run from spike root). Needs hyperfine, node on PATH.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname $0)/../mono"
T=node_modules/.bin/turbo
OX="lint format:check typecheck"
LEG="lint:eslint format:check:prettier typecheck"
R=../results/raw; mkdir -p $R
echo "load before: $(uptime)" > $R/load.txt
$T run build >/dev/null 2>&1   # dist present for --only runs
hyperfine -w 1 -r 5 -N --export-json $R/cold-ox.json  "$T run $OX --force --only --log-order=grouped --output-logs=none"
hyperfine -w 1 -r 5 -N --export-json $R/cold-leg.json "$T run $LEG --force --only --log-order=grouped --output-logs=none"
$T run $OX --only --output-logs=none >/dev/null 2>&1; $T run $LEG --only --output-logs=none >/dev/null 2>&1
hyperfine -w 2 -r 5 -N --export-json $R/cached-ox.json  "$T run $OX --only --output-logs=none"
hyperfine -w 2 -r 5 -N --export-json $R/cached-leg.json "$T run $LEG --only --output-logs=none"
# peak memory (max RSS of the largest single process; ru_maxrss of children)
for k in ox leg; do
  if [ $k = ox ]; then S=$OX; else S=$LEG; fi
  for i in 1 2 3; do /usr/bin/time -l $T run $S --force --only --output-logs=none 2>&1 | grep 'maximum resident' | awk '{print $1}'; done > $R/mem-turbo-$k.txt
done
for i in 1 2 3; do /usr/bin/time -l node_modules/.bin/oxlint -c .oxlintrc.json --type-aware apps packages 2>&1 | grep 'maximum resident' | awk '{print $1}'; done > $R/mem-oxlint-root.txt
for i in 1 2 3; do /usr/bin/time -l node_modules/.bin/eslint apps packages 2>&1 | grep 'maximum resident' | awk '{print $1}'; done > $R/mem-eslint-root.txt
echo "load after: $(uptime)" >> $R/load.txt
