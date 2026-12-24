# two-services spike

pnpm + Turborepo skeleton of DESIGN.md section 7: `apps/api` (Nest 12 + Fastify, Prisma 7, SQLite, Better Auth), `apps/alerts` (Prisma 6, Mongo; `src/main.ts` and `src/worker.ts`), `apps/mcp` (official SDK, own process), `apps/web` (Vite, imports the contracts), `packages/contracts` (zod). Report: `docs/research/two-services.md`.

Rerun (Node: `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH`):

```sh
docker run -d --name ts-redis -p 127.0.0.1:57601:6379 redis:7-alpine
docker run -d --name ts-mongo -p 127.0.0.1:57602:27017 mongo:8 --replSet rs0 --bind_ip_all
docker exec ts-mongo mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
corepack pnpm install
scripts/deploy.sh                      # turbo build + pnpm deploy --legacy --prod into $TMPDIR/ts-deploy-{api,alerts,mcp}
corepack pnpm turbo run build test typecheck --force      # ADR-0029 build/test, ADR-0027, ADR-0030 (apps/api/test)
# ADR-0029 smoke from the deployed dirs (needs a db push first, see report)
(cd $TMPDIR/ts-deploy-api && DATABASE_URL=file:$TMPDIR/ts-data/api.db node --input-type=module < <spike>/scripts/smoke-api.mjs)
cd tests && node adr0031.mjs && MODE=both node adr0032.mjs && MODE=aonly node adr0032.mjs && node adr0033.mjs
docker rm -f ts-redis ts-mongo
```

The `tests/*.mjs` scripts start api, alerts, worker and mcp from the deployed dirs and stop them at the end. Ports 57601-57615.
