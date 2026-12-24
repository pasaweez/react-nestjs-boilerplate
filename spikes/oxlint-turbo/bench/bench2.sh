#!/bin/bash
# per-task cold times and one-file-edit rerun. Run from anywhere.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname $0)/../mono"; T=node_modules/.bin/turbo; R=../results/raw
for t in lint lint:eslint format:check format:check:prettier typecheck; do
  uptime >> $R/load2.txt
  hyperfine -w 1 -r 5 -N --export-json $R/task-${t//:/_}.json "$T run $t --force --only --output-logs=none" >/dev/null
done
uptime >> $R/load2.txt
