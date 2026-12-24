#!/bin/bash
# Leaves one error path unhandled in a scratch copy and records what the compiler / type checker says. Run from the resilience dir.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
R=$(cd "$(dirname "$0")/.." && pwd); T=$(mktemp -d)
echo "## Go (go build / go vet)"
cp -r $R/go $T/go && cd $T/go
echo "--- G1: add a new sentinel ErrRateLimited, return it from fetch, do not touch toHTTP"
echo 'package main
import "errors"
var ErrRateLimited = errors.New("rate limited")
func init() { _ = ErrRateLimited }' > extra.go
go build -o /dev/null . && echo "go build: OK (no message)"; go vet ./... && echo "go vet: OK (no message)"
rm extra.go
echo "--- G2: call GetRecentQuakes and drop the error (qs, src, _ :=) "
sed -i.bak 's/qs, src, err := svc.GetRecentQuakes(r.Context(), minMag)/qs, src, _ := svc.GetRecentQuakes(r.Context(), minMag); var err error/' main.go
go build -o /dev/null . 2>&1 | head -5; echo "go build exit=${PIPESTATUS[0]}"; go vet ./... 2>&1 | head -3; echo "go vet exit=${PIPESTATUS[0]}"
mv main.go.bak main.go
echo "--- G3: call as a bare statement, ignoring all results"
sed -i.bak 's/qs, src, err := svc.GetRecentQuakes(r.Context(), minMag)/svc.GetRecentQuakes(r.Context(), minMag); var qs []Quake; var src string; var err error/' main.go
go build -o /dev/null . 2>&1 | head -5; echo "go build exit=${PIPESTATUS[0]}"; go vet ./... 2>&1 | head -3; echo "go vet exit=${PIPESTATUS[0]}"
mv main.go.bak main.go
echo "--- G4: err declared but never read"
sed -i.bak 's/if err != nil {\n\t\t\tif os/XX/; s/qs, src, err := svc.GetRecentQuakes(r.Context(), minMag)/qs, src, err := svc.GetRecentQuakes(r.Context(), minMag); _ = qs; _ = src/' main.go
python3 - <<'PY'
import re
s=open('main.go').read()
s=re.sub(r'\t\tif err != nil \{.*?\n\t\t\treturn\n\t\t\}\n','',s,count=1,flags=re.S)
open('main.go','w').write(s)
PY
go build -o /dev/null . 2>&1 | head -5
echo; echo "## TS"
mkdir $T/ts && cp -r $R/ts/src $R/ts/tsconfig.json $R/ts/package.json $T/ts/ && ln -s $R/ts/node_modules $T/ts/node_modules && cd $T/ts
tsc() { ./node_modules/.bin/tsc --noEmit 2>&1 | head -${1:-6}; echo "tsc exit=${PIPESTATUS[0]}"; }
echo "--- T1 exceptions: add class UpstreamRateLimited, throw it, leave toHttp alone"
cp src/exceptions.ts /tmp/ex.bak; echo 'export class UpstreamRateLimited extends UpstreamError {}
export const boom = () => { throw new UpstreamRateLimited(); };' >> src/exceptions.ts; tsc; cp /tmp/ex.bak src/exceptions.ts
echo "--- T2 exceptions: remove the try/catch around getRecentQuakes in handle"
python3 - <<'PY'
s=open('src/exceptions.ts').read()
s=s.replace("try { const r = await getRecentQuakes(minMag); return { status: 200, body: { quakes: r.quakes }, cache: r.source }; } catch (e) { return toHttp(e); }","const r = await getRecentQuakes(minMag); return { status: 200, body: { quakes: r.quakes }, cache: r.source };")
open('src/exceptions.ts','w').write(s)
PY
tsc; cp /tmp/ex.bak src/exceptions.ts
echo "--- T3 neverthrow: use result.value without checking isOk"
cp src/neverthrow.ts /tmp/nt.bak
python3 - <<'PY'
s=open('src/neverthrow.ts').read()
s=s.replace("export const handle = async (minMag: number): Promise<Reply> =>","export const handleBad = async (minMag: number): Promise<Reply> => { const r = await getRecentQuakes(minMag); return { status: 200, body: { quakes: r.value.quakes } }; };\nexport const handle = async (minMag: number): Promise<Reply> =>")
open('src/neverthrow.ts','w').write(s)
PY
tsc; cp /tmp/nt.bak src/neverthrow.ts
echo "--- T4 neverthrow: add kind 'rate_limited' to UpstreamErr, leave toHttp alone"
sed -i.x "s/  | { kind: 'circuit_open' };/  | { kind: 'circuit_open' }\n  | { kind: 'rate_limited' };/" src/neverthrow.ts; tsc; cp /tmp/nt.bak src/neverthrow.ts
echo "--- T5 neverthrow: drop the result of a Result-returning call (floating)"
python3 - <<'PY'
s=open('src/neverthrow.ts').read()
s=s.replace("export const handle = async","export const floating = async () => { getRecentQuakes(1); };\nexport const handle = async",1)
open('src/neverthrow.ts','w').write(s)
PY
tsc; cp /tmp/nt.bak src/neverthrow.ts
echo "--- T6 effect: add class RateLimited to UpstreamErr, leave catchTags alone"
cp src/effect.ts /tmp/ef.bak
sed -i.x "s/^type UpstreamErr = UpstreamTimeout/class RateLimited extends Data.TaggedError('RateLimited')<{}> {}\ntype UpstreamErr = RateLimited | UpstreamTimeout/" src/effect.ts; tsc 12; cp /tmp/ef.bak src/effect.ts
echo "--- T7 effect: delete the CircuitOpen entry of catchTags"
sed -i.x "/CircuitOpen: () => Effect.succeed/d" src/effect.ts; tsc 12; cp /tmp/ef.bak src/effect.ts
echo "--- T8 effect: skip catchTags and call runPromise on the effect that still has typed errors (no annotation on the variable)"
python3 - <<'PY'
s=open('src/effect.ts').read()
s=s.replace("  return Effect.runPromise(handled);","  void handled;\n  return Effect.runPromise(getRecentQuakes(minMag).pipe(Effect.map((r): Reply => ({ status: 200, body: r }))));")
open('src/effect.ts','w').write(s)
PY
tsc 12; cp /tmp/ef.bak src/effect.ts
rm -rf $T
