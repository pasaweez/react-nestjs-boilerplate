#!/usr/bin/env bash
# usage: verify.sh <label> stdio <cmd...>   |   verify.sh <label> http <url> [header]
# Runs Inspector CLI 2.20.0: tools/list, quakes_near, add_watch_area, resources/templates/list, resources/read.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
HERE="$(cd "$(dirname "$0")" && pwd)"; export MCP_CATALOG_PATH="$HERE/catalog.json"
label=$1; kind=$2; shift 2
out="$HERE/out/$label.txt"; mkdir -p "$HERE/out"; : > "$out"
if [ "$kind" = stdio ]; then T=("$@"); else T=(--transport http --server-url "$1"); [ -n "$2" ] && T+=(--header "$2"); fi
run() { echo "### $*" >> "$out"; timeout 60 "$HERE/node_modules/.bin/mcp-inspector" --cli "${T[@]}" "$@" >> "$out" 2>&1; echo "exit=$?" >> "$out"; }
run --method tools/list
run --method tools/call --tool-name quakes_near --tool-arg lat=35.6 lon=139.7 radiusKm=100 minMag=4
run --method tools/call --tool-name add_watch_area --tool-arg name=Tokyo lat=35.6 lon=139.7 radiusKm=100 minMagnitude=4
run --method resources/templates/list
run --method resources/read --uri quake://tokyo1
grep -c 'exit=0' "$out" | sed "s/^/$label exit0 of 5: /"
