# Better Auth spike (2026-12-20)

Report: `docs/research/better-auth.md`. Summary numbers: `results/better-auth-2026-12-20.json`; per-suite raw rows in `results/*.json`.

Setup (Node v24.20.0 from nvm; `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH`):

```sh
cd app && npm i
# containers (names and ports fixed by the brief)
docker run -d --name ba-mongo -p 57040:57040 mongo:8 --replSet rs0 --port 57040 --bind_ip_all
docker exec ba-mongo mongosh --port 57040 --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:57040"}]})'
docker run -d --name ba-oidc -p 57030:8080 ghcr.io/navikt/mock-oauth2-server:latest
# schema: `npx auth@latest generate --config src/auth-cli.ts --output prisma/sqlite.prisma -y` (BA_MCP=1 for the MCP tables), then add the generator output line;
# the committed prisma/*.prisma are the result. SQLite SchemaPush per combo:
for n in fastify-sqlite express-sqlite; do DATABASE_URL=file:./data/$n.db npx prisma db push; done   # Prisma 7 (prisma.config.ts)
for n in fastify-mongodb express-mongodb; do DATABASE_URL="mongodb://localhost:57040/ba_$n?replicaSet=rs0&directConnection=true" node node_modules/prisma6/build/index.js db push --schema prisma/mongodb.prisma --skip-generate; done
DATABASE_URL=file:./data/ba.db npx prisma generate; DATABASE_URL=mongodb://x node node_modules/prisma6/build/index.js generate --schema prisma/mongodb.prisma
npx esbuild spa/spa.jsx --bundle --outfile=spa/spa.js --format=iife --platform=browser --define:process.env.NODE_ENV=\"development\"
npm run build
```

Note: `prisma/sqlite.prisma` needed one manual edit: the generator emitted `@default([])` on a SQLite `String?` (invalid in Prisma). The `*.core.prisma.txt` files are the schemas without the MCP and api-key plugins.

Tests (each starts its own server on a fixed port 57002 to 57014; one at a time):

| Suite | Command |
|---|---|
| Core, 4 combos (adapter x db) | `cd tests && node core.mjs fastify sqlite 57002` (also `express sqlite 57003`, `fastify mongodb 57004`, `express mongodb 57005`) |
| Rate limit, cookie cache, Secure cookies | `node extras.mjs fastify` (or `express`) |
| Browser: cross-site cookies, passkeys (CDP virtual authenticator), OIDC social login, linking, state tamper | `node browser.mjs fastify` (needs ba-oidc running; starts the SPA static server on 57020) |
| JWKS by a separate process, also with the auth server stopped | `node jwks.mjs` |
| MCP over OAuth and API key | `node mcp.mjs fastify` (or `express`) |
| Guard latency | `node bench.mjs fastify` (`CONN=1` for one connection; `express` for the other adapter) |

Clean up: `docker rm -f ba-mongo ba-oidc`. Ports: 57002 to 57014 (servers), 57020 (SPA), 57030 (OIDC), 57040 (Mongo). Secrets in the app are fixed spike values, not real.
