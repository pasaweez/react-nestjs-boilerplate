#!/usr/bin/env bash
# Drift check: regenerate the spec from code, diff against the committed file in specs/, fail on any change.
#   ./drift.sh <option>            check one option (exit 0 = in sync, exit 1 = drift)
#   ./drift.sh <option> --prove    mutate one response field in code, expect the check to FAIL, revert, expect PASS
# Options: hono fastify nest huma swaggo-v1 swaggo-v2 specfirst
set -u
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
H="$(cd "$(dirname "$0")" && pwd)"; cd "$H"
opt=$1; mode=${2:-check}

gen() { # prints the spec to stdout
  case $opt in
    hono)      (cd hono && node gen.mjs) ;;
    fastify)   (cd fastify && node gen.mjs) ;;
    nest)      (cd nest && ./node_modules/.bin/tsc -p . && node dist/gen.js) ;;
    huma)      (cd huma && go run . openapi) ;;
    swaggo-v1) (cd swaggo-v1 && ../bin/v1/swag init -g main.go -o /tmp/swag-v1-$$ --outputTypes json >/dev/null 2>&1 && cat /tmp/swag-v1-$$/swagger.json; rm -rf /tmp/swag-v1-$$) ;;
    swaggo-v2) (cd swaggo-v2 && ../bin/v2/swag init -g main.go -o /tmp/swag-v2-$$ --v3.1 --outputTypes yaml >/dev/null 2>&1 && cat /tmp/swag-v2-$$/swagger.yaml; rm -rf /tmp/swag-v2-$$) ;;
    specfirst) # spec is the source: regenerate Go stubs and TS types, concatenate; drift = generated code not matching the spec
      (cd specfirst && ../bin/oapi/oapi-codegen -config oapi-codegen.yaml openapi.yaml >/dev/null 2>&1 && cat api/api.gen.go; ../lint/node_modules/.bin/openapi-typescript openapi.yaml -o /tmp/ts-$$.d.ts >/dev/null 2>&1; cat /tmp/ts-$$.d.ts; rm -f /tmp/ts-$$.d.ts) ;;
  esac
}
committed() {
  case $opt in
    hono) echo specs/hono.openapi.json;; fastify) echo specs/fastify.openapi.json;; nest) echo specs/nest.openapi.json;;
    huma) echo specs/huma.openapi.yaml;; swaggo-v1) echo specs/swaggo-v1.swagger.json;; swaggo-v2) echo specs/swaggo-v2.openapi.yaml;;
    specfirst) echo specs/specfirst.generated.txt;;
  esac
}
check() {
  gen > /tmp/drift-$opt-$$.out 2>/tmp/drift-$opt-$$.err
  if diff -u "$(committed)" /tmp/drift-$opt-$$.out > /tmp/drift-$opt-$$.diff; then echo "[$opt] OK: generated spec matches $(committed)"; return 0
  else echo "[$opt] DRIFT: generated spec differs from $(committed):"; head -20 /tmp/drift-$opt-$$.diff; return 1; fi
}
# mutation: file, exact old text, new text
mut() { case $opt in
  hono)      echo 'hono/app.mjs|id: z.string(), mag: z.number(), place: z.string()|id: z.string(), mag: z.number(), placeName: z.string()';;
  fastify)   echo "fastify/app.mjs|place: { type: 'string' }, time|placeName: { type: 'string' }, time";;
  nest)      echo 'nest/src/app.ts|@ApiProperty() place!: string;|@ApiProperty() placeName!: string;';;
  huma)      echo 'huma/main.go|Place string  `json:"place"`|Place string  `json:"placeName"`';;
  swaggo-v1) echo 'swaggo-v1/main.go|Place string  `json:"place"`|Place string  `json:"placeName"`';;
  swaggo-v2) echo 'swaggo-v2/main.go|Place string  `json:"place"`|Place string  `json:"placeName"`';;
  specfirst) echo 'specfirst/openapi.yaml|        place: { type: string }|        placeName: { type: string }';;
esac; }
if [ "$mode" = "--prove" ]; then
  IFS='|' read -r f old new <<<"$(mut)"
  cp "$f" "$f.orig"
  echo "--- step 1: baseline (expect OK)"; check; r1=$?
  OLD="$old" NEW="$new" python3 - "$f" <<'EOF'
import os,sys
p=sys.argv[1]; s=open(p).read(); o=os.environ['OLD']; n=os.environ['NEW']
assert o in s, 'mutation target not found'
open(p,'w').write(s.replace(o,n,1))
EOF
  echo "--- step 2: changed one response field in $f without updating the committed spec (expect DRIFT, exit 1)"; check; r2=$?
  mv "$f.orig" "$f"
  echo "--- step 3: reverted (expect OK)"; check; r3=$?
  echo "RESULT $opt baseline=$r1 mutated=$r2 reverted=$r3 (want 0,1,0)"
  [ $r1 -eq 0 ] && [ $r2 -eq 1 ] && [ $r3 -eq 0 ]
else
  check
fi
