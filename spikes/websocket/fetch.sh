#!/bin/sh
# Fetch the raw pages used by sources.py into raw/ (gitignored). Usage: sh fetch.sh
set -e
cd "$(dirname "$0")"; mkdir -p raw
get() { curl -sL -o "raw/$1" "$2"; }
for p in redis-adapter redis-streams-adapter adapter middlewares connection-state-recovery using-multiple-nodes; do get "$p.html" "https://socket.io/docs/v4/$p/"; python3 -I html2txt.py "raw/$p.html" > "raw/$p.txt"; done
get index.html "https://socket.io/docs/v4/"; python3 -I html2txt.py raw/index.html > raw/index.txt
get protocol.md "https://raw.githubusercontent.com/socketio/socket.io-protocol/main/Readme.md"
get zishang-upgrade.md "https://raw.githubusercontent.com/zishang520/socket.io/main/docs/UPGRADE.md"
get zishang-readme.md "https://raw.githubusercontent.com/zishang520/socket.io/main/README.md"
get zishang-redis-readme.md "https://raw.githubusercontent.com/zishang520/socket.io/main/adapters/redis/README.md"
get googollee-readme.md "https://raw.githubusercontent.com/googollee/go-socket.io/master/README.md"
get sio-redis-adapter-readme.md "https://raw.githubusercontent.com/socketio/socket.io-redis-adapter/main/README.md"
