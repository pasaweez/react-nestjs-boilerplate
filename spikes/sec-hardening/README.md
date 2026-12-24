# sec-hardening spike (2026-12-20)

Report: `docs/research/sec-hardening.md`. Pass flags: `results/sec-hardening.json` (copied to the repo-level `results/sec-hardening.json`). Raw: `results/a-ssrf.json`, `results/b-throttler.json`, `results/c-auth.json`.

Setup (Node v24.20.0):

```sh
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd spikes/sec-hardening
npm i                      # package.json carries an `overrides` entry: @nest-lab/throttler-storage-redis peers Nest <= 11
npm rebuild better-sqlite3 # install scripts are not run by default
mkdir -p data && DATABASE_URL=file:./data/c.db npx prisma generate && DATABASE_URL=file:./data/c.db npx prisma db push   # empty schema template for item C
npm run build
docker run -d --name sh-redis -p 57500:6379 redis:7-alpine   # item B
```

Run (one at a time):

| Item | Command | Ports |
|---|---|---|
| A | `node tests/a-ssrf.mjs` (needs internet for nip.io, localtest.me, example.com) | 57520 to 57523 |
| B | `node tests/b-throttler.mjs` | 57500 (Redis), 57510, 57511 |
| C | `node tests/c-auth.mjs [cache\|reuse\|ttl\|dcr\|totp]` (ttl waits about 65 s; totp about 40 s) | 57590 |
| Summary | `node tests/summarize.mjs` | |

Clean up: `docker rm -f sh-redis`. Test-only overrides in `src/ssrf.ts` (`allow`, `allowHttp`) must never be set in production. Secrets in `src/c-auth.ts` are fixed spike values.
