#!/bin/sh
# Waits for the first chunk to finish, then runs the remaining single-process configs in one resumable harness run.
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname "$0")"
while pgrep -f "run.mjs --configs ts-express,go-nethttp,ts-fastify" >/dev/null; do sleep 20; done
ulimit -n 65536
node run.mjs --configs go-chi,ts-hono,go-echo,ts-nest-express,go-gin,ts-nest-fastify,go-fiber,ts-adonis > raw/chunk2.log 2>&1
