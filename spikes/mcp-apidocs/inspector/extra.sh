#!/usr/bin/env bash
# Extra checks per server over HTTP: bad args (lat=200), wire protocol probe (initialize, server/discover), missing resource.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
HERE="$(cd "$(dirname "$0")" && pwd)"; export MCP_CATALOG_PATH="$HERE/catalog.json"
url=$1; label=$2; out="$HERE/out/extra-$label.txt"; : > "$out"
I="$HERE/node_modules/.bin/mcp-inspector --cli --transport http --server-url $url"
echo "### bad args lat=200" >> "$out"; timeout 60 $I --method tools/call --tool-name quakes_near --tool-arg lat=200 lon=0 radiusKm=10 >> "$out" 2>&1; echo "exit=$?" >> "$out"
echo "### missing resource" >> "$out"; timeout 60 $I --method resources/read --uri quake://nope >> "$out" 2>&1; echo "exit=$?" >> "$out"
H=(-H 'content-type: application/json' -H 'accept: application/json, text/event-stream')
echo "### raw initialize 2025-11-25" >> "$out"; curl -s -m 10 -X POST $url "${H[@]}" -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"t","version":"1"}}}' | head -c 400 >> "$out"; echo >> "$out"
echo "### raw server/discover (2026-07-28)" >> "$out"; curl -s -m 10 -X POST $url "${H[@]}" -H 'Mcp-Method: server/discover' -d '{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}' | head -c 500 >> "$out"; echo >> "$out"
