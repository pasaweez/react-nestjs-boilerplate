#!/bin/bash
# Contract suite (SQLite only) for bun and sqlc under three drivers, then cross-compile with CGO_ENABLED=0, then static image sizes.
cd "$(dirname "$0")"; export GOFLAGS=-mod=mod CAND=bun,sqlc DB_TYPE=sqlite
for t in "" modernc ncruces; do
  echo "=== driver tag '${t:-mattn (default)}'"
  go test -tags "$t" -run TestContract -count=1 -v . 2>&1 | grep -E "^(=== RUN|--- (PASS|FAIL)|\s+--- (PASS|FAIL)|ok|FAIL|PASS)" | grep -vE "=== RUN" | sed -E 's/\([0-9.]+s\)//' | sort | uniq -c | sort -rn | head -30
done
