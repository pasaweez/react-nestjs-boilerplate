#!/bin/sh
# Prisma 6.19 (MongoDB) client needs its own @prisma/client@6 runtime next to it; the app's @prisma/client is 7.x.
set -e
D=dist/prisma/generated/mongodb
mkdir -p $D/node_modules/@prisma
rm -rf $D/node_modules/@prisma/client
cp -R node_modules/@prisma/client6 $D/node_modules/@prisma/client
cp src/prisma/generated/mongodb/*.node $D/
# Prisma 6.19 on SQLite: same runtime copy next to its generated client.
D6=dist/prisma/generated/sqlite6
mkdir -p $D6/node_modules/@prisma
rm -rf $D6/node_modules/@prisma/client
cp -R node_modules/@prisma/client6 $D6/node_modules/@prisma/client
cp src/prisma/generated/sqlite6/*.node $D6/
