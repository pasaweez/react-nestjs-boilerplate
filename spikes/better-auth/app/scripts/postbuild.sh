#!/bin/sh
# Prisma 6 (MongoDB) generated client imports @prisma/client/runtime/library; the app's @prisma/client is 7.x.
# Give the generated folder its own @prisma/client@6 and engine (same trick as spikes/prisma8).
set -e
D=dist/generated/mongodb
mkdir -p $D/node_modules/@prisma
rm -rf $D/node_modules/@prisma/client
cp -R node_modules/@prisma/client6 $D/node_modules/@prisma/client
cp src/generated/mongodb/*.node $D/
