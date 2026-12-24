#!/bin/sh
# 3 wrong cases against web/Areas.tsx; each must make tsc fail. Run from the spike dir.
set -u
cp web/Areas.tsx /tmp/Areas.orig.tsx
run() { # name, python-replace old, new
  python3 - "$2" "$3" <<'PY'
import sys
p='web/Areas.tsx'; s=open(p).read(); o,n=sys.argv[1],sys.argv[2]
assert o in s, o
open(p,'w').write(s.replace(o,n,1))
PY
  out=$(npx tsc -p tsconfig.json 2>&1); rc=$?
  echo "== $1: tsc exit $rc"; echo "$out" | grep -E "error" | head -3
  cp /tmp/Areas.orig.tsx web/Areas.tsx
}
run wrong-body-field "name: 'Bang Na home'" "nmae: 'Bang Na home'"
run wrong-path-param-type "useGetArea(id, auth)" "useGetArea('12', auth)"
run nonexistent-response-field "area.data.data.name}" "area.data.data.title}"
