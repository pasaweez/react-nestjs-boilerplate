"""Verify every quote against the raw file (whitespace-normalised) and write docs/research/sources/websocket.md.
Run: python3 -I sources.py   (needs raw/ from fetch.sh). Fetch date is the day the raw files were saved."""
import re, sys, pathlib
HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent.parent / "docs/research/sources/websocket.md"
DATE = "2026-12-20"
norm = lambda s: re.sub(r"[\s​]+", " ", s).strip()
S = [
 ("Socket.IO docs: Redis adapter", "https://socket.io/docs/v4/redis-adapter/", "redis-adapter.txt",
  "Which Redis adapter is current, what it does when Redis is down, sticky sessions, sharded adapter needs.", [
  ("How it works", "The Redis adapter relies on the Redis Pub/Sub mechanism."),
  ("Usage", "For new developments, we recommend using the sharded adapter, which takes advantage of the sharded Pub/Sub feature introduced in Redis 7.0."),
  ("Supported features", "Connection state recovery4.6.0❌ NO"),
  ("With Redis sharded Pub/Sub", "Sharded Pub/Sub was introduced in Redis 7.0 in order to help scaling the usage of Pub/Sub in cluster mode."),
  ("With Redis sharded Pub/Sub / With redis", "Redis 7.0"),
  ("Common questions", "Is there any data stored in Redis?"),
  ("Common questions", "No, the Redis adapter uses the Pub/Sub mechanism to forward the packets between the Socket.IO servers, so there are no keys stored in Redis."),
  ("Common questions", "Yes. Failing to do so will result in HTTP 400 responses (you are reaching a server that is not aware of the Socket.IO session)."),
  ("Common questions", "In case the connection to the Redis server is severed, the packets will only be sent to the clients that are connected to the current server."),
  ("Security considerations", "The Redis adapter assumes that Redis is part of the trusted internal infrastructure."),
 ]),
 ("Socket.IO docs: Redis Streams adapter", "https://socket.io/docs/v4/redis-streams-adapter/", "redis-streams-adapter.txt",
  "What the streams adapter adds (resume after Redis disconnection, connection state recovery).", [
  ("How it works", "The adapter will use a Redis stream to forward packets between the Socket.IO servers."),
  ("How it works", "The main difference with the existing Redis adapter (which use the Redis Pub/Sub mechanism) is that this adapter will properly handle any temporary disconnection to the Redis server and resume the stream without losing any packets."),
  ("How it works", "if connection state recovery is enabled, the sessions will be stored in Redis as a classic key/value pair"),
  ("Supported features", "Connection state recovery4.6.0✅ YES (since version 0.1.0)"),
  ("Common questions", "Unlike the classic Redis adapter, this adapter will properly handle any temporary disconnection to the Redis server and resume the stream without losing any packets."),
 ]),
 ("Socket.IO docs: Adapters (introduction)", "https://socket.io/docs/v4/adapter/", "adapter.txt",
  "Which adapters the Socket.IO team maintains.", [
  ("Adapter", "Here is the list of adapters that are maintained by our team:"),
  ("Adapter", "the Redis adapter"), ("Adapter", "the Redis Streams adapter"),
  ("Adapter", "Please note that enabling sticky sessions is still needed when using multiple Socket.IO servers and HTTP long-polling."),
 ]),
 ("Socket.IO docs: Middlewares", "https://socket.io/docs/v4/middlewares/", "middlewares.txt",
  "Handshake auth and rejection (check S3).", [
  ("Sending credentials", "The client can send credentials with the auth option:"),
  ("Handling middleware error", "If the next method is called with an Error object, the connection will be refused and the client will receive an connect_error event."),
  ("Middlewares", "Note: this function will be executed only once per connection (even if the connection consists in multiple HTTP requests)."),
 ]),
 ("Socket.IO docs: Connection state recovery", "https://socket.io/docs/v4/connection-state-recovery/", "connection-state-recovery.txt",
  "Check 4: what is restored after a disconnection.", [
  ("Connection state recovery", "Connection state recovery is a feature which allows restoring a client's state after a temporary disconnection, including any missed packets."),
  ("Disclaimer", "please be aware that the recovery will not always be successful."),
  ("Usage", "Upon an unexpected disconnection (i.e. no manual disconnection with socket.disconnect()), the server will store the id, the rooms and the data attribute of the socket."),
 ]),
 ("Socket.IO docs: Introduction (features over plain WebSockets)", "https://socket.io/docs/v4/", "index.txt",
  "What the app loses with a plain WebSocket fallback.", [
  ("What Socket.IO is not", "Socket.IO is NOT a WebSocket implementation."),
  ("What Socket.IO is not", "That is why a WebSocket client will not be able to successfully connect to a Socket.IO server, and a Socket.IO client will not be able to connect to a plain WebSocket server either."),
  ("HTTP long-polling fallback", "The connection will fall back to HTTP long-polling in case the WebSocket connection cannot be established."),
  ("Automatic reconnection", "And when the client eventually gets disconnected, it automatically reconnects with an exponential back-off delay, in order not to overwhelm the server."),
  ("Packet buffering", "The packets are automatically buffered when the client is disconnected, and will be sent upon reconnection."),
  ("Acknowledgements", "Socket.IO provides a convenient way to send an event and receive a response:"),
  ("Broadcasting", "On the server-side, you can send an event to all connected clients or to a subset of clients:"),
  ("Is Socket.IO still needed today?", "we believe that, if you use plain WebSockets for your application, you will eventually need to implement most of the features that are already included (and battle-tested) in Socket.IO, like reconnection, acknowledgements or broadcasting."),
 ]),
 ("Socket.IO docs: Using multiple nodes", "https://socket.io/docs/v4/using-multiple-nodes/", "using-multiple-nodes.txt",
  "Why the spike needs no load balancer: websocket-only clients, direct to each instance.", [
  ("Load balancing", "you have to make sure that all requests associated with a particular session ID reach the process that originated them."),
  ("Load balancing", "disabling HTTP long-polling"),
 ]),
 ("Socket.IO protocol (socketio/socket.io-protocol)", "https://github.com/socketio/socket.io-protocol/blob/main/Readme.md", "protocol.md",
  "Protocol version that socket.io-client v4 speaks.", [
  ("Difference between v5 and v4", "The 5th revision (current) of the Socket.IO protocol is used in Socket.IO v3 and above (`v3.0.0` was released in November 2020)."),
 ]),
 ("zishang520/socket.io upgrade guide", "https://github.com/zishang520/socket.io/blob/main/docs/UPGRADE.md", "zishang-upgrade.md",
  "Which Socket.IO protocol the Go server implements.", [
  ("What's New in v3", "Aligned with the Socket.IO v4+ protocol for improved compatibility with the JavaScript ecosystem"),
  ("Protocol Compatibility Update", "Your client-side Socket.IO library must be upgraded to version 4.x or higher."),
 ]),
 ("zishang520/socket.io README", "https://github.com/zishang520/socket.io/blob/main/README.md", "zishang-readme.md",
  "Go module list and adapters.", [
  ("Intro", "A modern, idiomatic Go implementation of [Socket.IO](https://socket.io/), designed for real-time, bidirectional communication over WebSockets and other transports."),
  ("Getting Started", "Install the Valkey adapter:"),
  ("Modules", "This project is a monorepo containing the following Go modules:"),
 ]),
 ("zishang520/socket.io Redis adapter README", "https://github.com/zishang520/socket.io/blob/main/adapters/redis/README.md", "zishang-redis-readme.md",
  "The Go Redis adapter.", [
  ("Description", "A Redis adapter for Socket.IO server in Go, allowing to scale Socket.IO applications across multiple processes or servers."),
 ]),
 ("googollee/go-socket.io README", "https://github.com/googollee/go-socket.io/blob/master/README.md", "googollee-readme.md",
  "Archived status and supported client version.", [
  ("Top of file", "This repo is archived. Please check forked repos https://github.com/sshaplygin/go-socket.io or https://github.com/feederco/go-socket.io."),
  ("Top of file", "Current this library supports 1.4 version of the Socket.IO client."),
 ]),
 ("socketio/socket.io-redis-adapter README", "https://github.com/socketio/socket.io-redis-adapter/blob/main/README.md", "sio-redis-adapter-readme.md",
  "Package purpose and its table of contents (sharded adapter is part of the same package).", [
  ("Intro", "The `@socket.io/redis-adapter` package allows broadcasting packets between multiple Socket.IO servers."),
  ("Table of contents", "With Redis sharded Pub/Sub"),
 ]),
]
bad = 0; out = ["# Sources: websocket (Socket.IO, Redis adapters, Go servers)", "",
  f"Fetch date for every entry: {DATE}. Quotes are checked by `spikes/websocket/sources.py` against the raw files saved by `fetch.sh` (whitespace normalised; web pages were converted to text by `html2txt.py`, so table cells appear joined, e.g. `Connection state recovery4.6.0❌ NO`).", ""]
for title, url, f, use, quotes in S:
    raw = norm((HERE / "raw" / f).read_text(encoding="utf8"))
    out += [f"## {title}", f"URL: {url} (fetched {DATE}). Used for: {use}"]
    for sec, q in quotes:
        ok = norm(q) in raw
        if not ok: bad += 1; print("MISSING:", f, "|", q[:80])
        out.append(f"- ({sec}) \"{q}\"" if ok else f"- ({sec}) UNVERIFIED \"{q}\"")
    out.append("")
out += ["## Measurements used as sources (not quotes)", "- GitHub API `repos/socketio/socket.io-redis-adapter` (2026-12-20): `archived: false`, `pushed_at: 2026-06-22`; last commits: 2026-06-22 `docs: add security notice`, 2026-01-20 `test: test with redis@5`, 2026-01-20 `test: add test with ioredis and Redis cluster (#570)`, 2024-03-13 `chore(release): 8.3.0`.",
 "- npm registry (2026-12-20): `@socket.io/redis-adapter` 8.3.0 published 2024-03-13 (latest); `@socket.io/redis-streams-adapter` 0.3.1 published 2026-03-12; `socket.io` 4.8.4; `socket.io-client` 4.8.4.",
 "- Go module proxy (2026-12-20): `github.com/zishang520/socket.io/v3` v3.0.6 (2026-09-22); `github.com/googollee/go-socket.io` v1.7.0 (2023-02-08); `github.com/coder/websocket` v1.8.17.",
 "- GitHub tree of `zishang520/socket.io` main: `adapters/redis/adapter/redis-adapter.go`, `sharded-adapter.go`, `streams-adapter.go`.", ""]
OUT.write_text("\n".join(out), encoding="utf8"); print("written", OUT, "unverified:", bad)
