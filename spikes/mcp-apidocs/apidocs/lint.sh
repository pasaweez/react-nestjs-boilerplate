#!/usr/bin/env bash
# Spectral default ruleset (spectral:oas) on every committed spec. Prints counts per file as JSON-ish lines.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
H="$(cd "$(dirname "$0")" && pwd)"; cd "$H"
for f in specs/*.json specs/*.yaml; do
  n=$(grep -m1 -oE '"?(openapi|swagger)"?: *"?[0-9.]+' "$f" | tr -d '" ' )
  lint/node_modules/.bin/spectral lint "$f" --ruleset lint/.spectral.yaml -f json 2>/dev/null | sed -n '/^\[/,$p' | python3 -c "
import json,sys,collections
t=sys.stdin.read().strip() or '[]'
d,_=json.JSONDecoder().raw_decode(t); c=collections.Counter(x['severity'] for x in d); r=collections.Counter(x['code'] for x in d)
print('$f', '$n', 'errors',c[0],'warnings',c[1], dict(r))"
done
