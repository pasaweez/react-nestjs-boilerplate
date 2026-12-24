#!/usr/bin/env bash
# Prints folder trees, line counts, generated files. Run from spikes/router
nb() { grep -c -v '^\s*$' "$@" | awk -F: '{print}' ; }
echo "== RR route tree"; (cd rr && find app -type f -not -path 'app/shared/*' -not -path 'app/components/*' | sort)
echo "== TSR route tree"; (cd tsr && find src -type f -not -path 'src/shared/*' -not -path 'src/components/*' | sort)
echo; echo "== non-blank lines, route files"
for f in rr/app/routes.ts rr/app/root.tsx rr/react-router.config.ts rr/vite.config.ts rr/app/routes/*.tsx; do printf "%4d %s\n" $(grep -c -v '^\s*$' "$f") "$f"; done
for f in tsr/src/main.tsx tsr/src/routes/*.tsx tsr/src/routes/_app/*.tsx tsr/vite.config.ts tsr/index.html; do printf "%4d %s\n" $(grep -c -v '^\s*$' "$f") "$f"; done
echo; echo "== sums (non-blank): RR app/routes.ts+root+routes/*+config; TSR main+routes/**"
cat rr/app/routes.ts rr/app/root.tsx rr/react-router.config.ts rr/app/routes/*.tsx | grep -c -v '^\s*$'
cat tsr/src/main.tsx tsr/src/routes/*.tsx tsr/src/routes/_app/*.tsx | grep -c -v '^\s*$'
echo; echo "== generated files"
echo "RR .react-router:"; (cd rr && find .react-router -type f | sort | head -30; echo "count: $(find .react-router -type f | wc -l)  lines: $(find .react-router -type f -exec cat {} + | wc -l)")
echo "TSR routeTree.gen.ts lines: $(wc -l < tsr/src/routeTree.gen.ts)"
echo; echo "== shared page components (non-blank lines)"; for f in shared/src/pages/*.tsx; do printf "%4d %s\n" $(grep -c -v '^\s*$' "$f") "$f"; done
