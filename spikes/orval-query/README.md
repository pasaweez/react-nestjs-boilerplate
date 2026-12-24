# orval-query spike (2026-12-20)

Report: `docs/research/orval-query.md`. Numbers: `results/orval-query.json` (repo root) and `results/` here.

```
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
npm install --legacy-peer-deps
npx tsc -p tsconfig.server.json                 # builds dist/ (Nest 12 needs decorator metadata, so tsc)
node dist/server/spec.js openapi/openapi.json   # code-first spec (OpenAPI 3.1)
npx orval --config orval.config.ts              # projects: single, tags, zod (gen/)
npx tsc -p tsconfig.json                        # frontend type-check (baseline passes)
sh bench/wrong.sh                               # 3 wrong cases, each must fail tsc
npx vitest run                                  # spawns server on port 57100, runs hooks + zod agreement
hyperfine -N --warmup 1 --runs 5 'node_modules/.bin/orval --config orval.config.ts -p tags'
```
`openapi/openapi-n-committed.json` is the copy of the validation spike spec; `openapi/openapi.json` adds `GET /areas/{id}`.
