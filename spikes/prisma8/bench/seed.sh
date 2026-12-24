#!/bin/bash
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:/opt/homebrew/bin:$PATH MONGO_HOST=${MONGO_HOST:-localhost:56900}
D="$(cd "$(dirname "$0")/.." && pwd)"
node $D/ts/dist/bench/main.js seed sqlite mikroorm,prisma,prisma8 && node $D/ts/dist/bench/main.js seed mongodb mikroorm,prisma,prisma8
