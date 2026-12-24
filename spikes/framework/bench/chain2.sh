#!/bin/sh
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname "$0")"
ulimit -n 65536
node run.mjs --configs go-gin,ts-nest-fastify,go-fiber,ts-adonis,ts-fastify-cluster4 > raw/chunk3.log 2>&1
