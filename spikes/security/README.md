# security spikes (webhooks, auth, validation)

Run from this directory. Node: `export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH`. Go 1.27.5. No Docker needed (everything is in-process or on 127.0.0.1; SQLite only).

Install once: `(cd webhooks/ts && npm i)`, `(cd auth/ts && npm i)`, `(cd validation/ts && npm i)`. Go modules download on first `go test`.

| Area | Rerun |
|---|---|
| Webhooks, Go (official + hand-written, receiver, sender, outbox) | `cd webhooks/go && go build -o xwh-go ./cmd/xwh && go test ./... -count=1 -v` |
| Webhooks, TS + cross-verify 16 pairs + crash injection (needs `webhooks/go/xwh-go` from the line above) | `cd webhooks/ts && node --test test.mjs` (writes `webhooks/results-ts.json`) |
| Auth, TS (jose) | `cd auth/ts && node --test test.mjs` (writes `auth/results-ts.json`) |
| Auth, Go (golang-jwt v5 and jwx v3) | `cd auth/go && go test ./... -count=1 -v` (the `RESULT` lines are the numbers in the report) |
| Password hash timing | `cd auth/bench-hash && node hash.mjs` and `cd go && go run .` (median of 20 after 3 warm-ups, 5 runs; takes about 10 min) |
| Validation, TS correctness + JSON Schema + parity | `cd validation/ts && npx tsx run.ts` (writes `validation/results/validation-ts.json` and `results/schemas/*.json`) |
| Validation, TS type inference | `cd validation/ts && npx tsc -p .` (exit 0 = all type assertions hold) |
| Validation, TS ops/s (indicative) | `cd validation/ts && npx tsx bench.ts` |
| Validation, Go | `cd validation/go && go run .` and `go test -run xxx -bench . -benchmem -count 3` |
| Sources check | `bash fetch.sh && python3 -I sources.py` (rewrites `docs/research/sources/security.md`) |

Secrets are generated at run time (`whsec_` + random bytes, RSA keys per run). Nothing secret-looking is committed.
`webhooks/go/xwh-go` is a build output and is gitignored.
Ports: the in-process test servers use OS-assigned ephemeral ports on 127.0.0.1 (not pinned to 56300-56399); they live a few seconds each.
