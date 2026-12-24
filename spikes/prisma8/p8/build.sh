#!/bin/sh
# copy emitted contract artefacts of both services next to the candidate, then compile
set -e
cd "$(dirname "$0")"
mkdir -p src/contracts/sqlite src/contracts/mongo
cp svc-sqlite/src/prisma/contract.json svc-sqlite/src/prisma/contract.d.ts src/contracts/sqlite/
cp svc-mongo/src/prisma/contract.json svc-mongo/src/prisma/contract.d.ts src/contracts/mongo/
npx tsc -p tsconfig.json
