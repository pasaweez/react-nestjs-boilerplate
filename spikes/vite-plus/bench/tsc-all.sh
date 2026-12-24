#!/bin/bash
# type check every package with plain tsc (same project set vp check type-checks)
cd "$(dirname "$0")/../mono" || exit 1
rc=0
for p in packages/contracts packages/db apps/api apps/mcp apps/worker apps/web; do node_modules/.bin/tsc --noEmit -p $p || rc=1; done
exit $rc
