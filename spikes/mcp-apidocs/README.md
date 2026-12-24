# mcp-apidocs spikes (run 2026-12-19)

Setup: `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH`. Ports 56401-56416 only.

## MCP (data/, mcp-ts/, mcp-go-sdk/, mcp-mark3/, inspector/)

    python3 data/seed.py                                   # data/quakes.db (201 quakes)
    (cd mcp-ts && npm i)                                   # @modelcontextprotocol/server 2.6.0, node 2.1.3, zod 4.6.7
    (cd mcp-go-sdk && go build -o quake-mcp .)             # go-sdk v1.9.1
    (cd mcp-mark3  && go build -o quake-mcp .)             # mcp-go v1.10.0
    (cd inspector && npm i)                                # @modelcontextprotocol/inspector 2.20.0
    # servers: MODE=stdio|http PORT=.. MCP_TOKEN=.. DB_PATH=<copy of quakes.db>
    cp data/quakes.db /tmp/q.db
    DB_PATH=/tmp/q.db inspector/verify.sh ts-stdio stdio node mcp-ts/server.mjs
    DB_PATH=/tmp/q.db MODE=http PORT=56401 node mcp-ts/server.mjs &
    inspector/verify.sh ts-http http http://127.0.0.1:56401/mcp
    inspector/extra.sh http://127.0.0.1:56401/mcp ts       # bad args, missing resource, raw initialize and server/discover

Outputs: `inspector/out/*.txt`. `inspector/out/first-attempt-errors/` holds the Go SDK panic from the first build.

## API docs (apidocs/)

    (cd apidocs/lint && npm i)                  # spectral-cli 6.17.1, asyncapi cli 6.3.1, openapi-typescript 7.13.0, openapi-fetch 0.17.0
    apidocs/lint.sh                             # Spectral default ruleset (spectral:oas) on specs/*
    apidocs/drift.sh <hono|fastify|nest|huma|swaggo-v1|swaggo-v2|specfirst> [--prove]
    apidocs/smoke.mjs <port>                    # 7 contract checks against a running server
    lint/node_modules/.bin/asyncapi validate asyncapi/asyncapi.yaml

Go tools are installed with `GOBIN=apidocs/bin/...` (not committed): swag v1.16.6 (`bin/v1`), swag v2.0.0-rc6 (`bin/v2`), oapi-codegen v2.9.0 (`bin/oapi`).
Results: `apidocs/results/`. Agent-readability trial code: `apidocs/agentread/`.
