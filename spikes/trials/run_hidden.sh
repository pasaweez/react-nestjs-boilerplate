#!/bin/bash
# usage: run_hidden.sh <skeleton-copy-dir> <a|b|c> <t1|t2|t3>
# Copies the hidden check into the run dir, runs it, prints JSON summary, removes it again.
set -u
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
D=$1; S=$2; T=$3; H=<repo>/spikes/trials/hidden
if [ "$S" = c ]; then HD="$D/test/__hidden__"; AD=$H/c; else HD="$D/apps/__hidden__"; AD=$H/ab; fi
mkdir -p "$HD"; cp $H/common/seed.ts $H/common/$T.test.ts "$HD"/; cp $AD/adapter.ts "$HD"/adapter.ts
cd "$D" && npx vitest run "__hidden__/$T.test.ts" --reporter=json --outputFile=/tmp/hidden-out.json >/dev/null 2>&1
python3 -I -c "
import json
try:
    j=json.load(open('/tmp/hidden-out.json')); print('HIDDEN', 'PASS' if j['success'] else 'FAIL', j['numPassedTests'], '/', j['numTotalTests'])
except Exception as e: print('HIDDEN ERROR', e)
"
rm -f /tmp/hidden-out.json
rm -f "$HD/seed.ts" "$HD/$T.test.ts" "$HD/adapter.ts"
