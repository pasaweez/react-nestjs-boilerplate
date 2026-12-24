# websocket spike (Socket.IO, TS vs Go)

Report: `docs/research/websocket.md`. Sources: `docs/research/sources/websocket.md`. Summary JSON: `results/websocket-2026-12-20.json`.

Layout
- `ts/server.mjs`: socket.io 4.8.4, `ADAPTER=none|classic|sharded|streams`, jose JWT validator (same rules as `docs/research/security.md`).
- `go/main.go`: zishang520/socket.io v3.0.6, same env, golang-jwt v5.4.0 validator. Same HTTP side endpoints as TS: `/health`, `/emit`, `/bench/start`.
- `go-legacy/`: googollee/go-socket.io v1.7.0, one connect attempt only.
- `bench/`: `lib.mjs` (keys, token minting, server spawn), `correctness.mjs` (checks 1 to 4), `recovery.mjs` (connection state recovery), `legacy.mjs`, `load.mjs` (one load run), `runall.mjs` (rotation over candidates), `aggregate.py`.
- `results-raw/`: per-run JSON (committed, small). `keys/` is generated at run time and ignored.
- `fetch.sh`, `html2txt.py`, `sources.py`: re-fetch the doc pages and verify every quote in the sources file.

Setup (once)
```sh
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
docker run -d --name ws-redis -p 127.0.0.1:56700:6379 redis:7-alpine redis-server --save "" --appendonly no
(cd ts && npm install) ; (cd bench && npm install)
(cd go && GOFLAGS=-mod=mod go build -o ws-go .) ; (cd go-legacy && GOFLAGS=-mod=mod go build -o legacy .)
```

Run (from `bench/`; args are separate words, not one quoted string)
```sh
node correctness.mjs ts classic ../results-raw/correct-ts-classic.json   # also: ts sharded|streams|none, go classic|sharded|streams
node recovery.mjs ts streams ../results-raw/recovery-ts-streams-SIGTERM.json SIGTERM   # or SIGKILL
node legacy.mjs
node runall.mjs 3                      # 6 candidates x 3 runs, 1,000 clients, 50 rooms, 60 s, order rotated by 2 each run
HEADROOM=1 node runall.mjs 2           # 10x message rate probe
python3 -I aggregate.py out.json       # medians and min/max over runs
```

Cleanup: `docker rm -f ws-redis`.
