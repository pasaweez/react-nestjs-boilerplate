# Security: webhooks, own JWT + refresh auth, validation

Written 2026-12-19. Evidence only; no final pick (owner picks). Sources with exact quotes: `docs/research/sources/security.md`. Spikes: `spikes/security/` (README has every rerun command). Summary numbers: `results/security-2026-12-19.json`.

Machine: Apple M3, 16 GB, macOS 27.2.1, Node v24.20.0, Go 1.27.5. SQLite only (Node `node:sqlite`, Go `modernc.org/sqlite` v1.64.0). The Mac was shared with other agents (loadavg 30 to 124 during runs), so every timing below is noisy; correctness results are not affected.

## 1. Question and candidates

| Area | Question | Candidates (version used) |
|---|---|---|
| Webhooks | Signed, retried, idempotent, in and out. Do the official libs interoperate across TS and Go? | `standardwebhooks` npm 1.4.2; `github.com/standard-webhooks/standard-webhooks/libraries/go` v1.4.2; one hand-written HMAC per language; Svix (compare by docs only) |
| Auth | Own JWT (15 min) + refresh rotation with reuse detection, one validator for HTTP and Socket.IO handshake | TS: `jose` 6.3.1, better-auth 1.7.31 (docs only). Go: `golang-jwt/jwt/v5` v5.4.0, `lestrrat-go/jwx/v3` v3.5.1 |
| Password hash | Time per hash at OWASP parameters | TS: `@node-rs/argon2` 2.2.2, `argon2` 0.45.3, `bcrypt` 6.0.0, `bcryptjs` 3.0.3. Go: `golang.org/x/crypto` v0.62.0 (argon2, bcrypt) |
| Validation | Same 23-leaf payload (WatchArea + nested user prefs), same rules | TS: `zod` 4.6.7, `valibot` 1.6.0 (+ `@valibot/to-json-schema` 1.8.1), `typebox` 1.4.10, `class-validator` 0.15.1 (+ `class-transformer` 0.5.1, `class-validator-jsonschema` 5.2.0). Go: `go-playground/validator/v10` v10.30.6, `go-ozzo/ozzo-validation/v4` v4.7.0. JSON Schema checker: `ajv` 8.20.0 (2020-12 mode) |

## 2. Method

- Webhooks. Sender = SQLite outbox table + polling worker; every attempt is re-signed with a new `webhook-timestamp` and the same `webhook-id`. Receiver verifies, then inserts `webhook-id` (PRIMARY KEY) and the side effect in one SQLite transaction; a duplicate id answers 200 and does nothing. Each language has the official lib path and a hand-written HMAC path behind the same functions. Cross-verify: TS and Go CLIs (`xwh.mjs`, `xwh-go`) sign and verify on stdin JSON, driven by the TS test: 2 signer languages x 2 impls x 2 verifier languages x 2 impls = 16 pairs, each with a good body and a tampered body. Backoff in the tests is scaled down (400, 800, 1600 ms) so the suite runs in seconds; the schedule shape is the point, not the values.
- Auth. One `Auth`/`Service` object holds the validator (`verifyAccess` / `Authenticate`), the SQLite refresh table (SHA-256 of the token, `family_id`, `used_at`, `revoked_at`), and is called by an HTTP middleware and a `socketHandshake()` function. RS256, `iss`, `aud`, `typ: at+jwt`, access TTL 15 min, refresh TTL 30 days. Attack tokens are built by hand because the libraries refuse to sign them. A "naive verifier" that trusts the header `alg` is the negative control.
- Hash timing. 3 warm-ups, then 20 timed hashes, median; 5 runs per language (the brief's minimum), reporting the median and the range of the run medians. This is a security parameter check (OWASP says under one second), not a library ranking.
- Validation. 28 cases (2 valid, 26 invalid) from one file (`validation/cases.mjs`, exported to `cases.json` for Go). Each library's errors are normalised to `path`, `code`, `message`. Pass = an error whose path equals the expected path. JSON Schema is emitted by each library, meta-validated and compiled by Ajv 2020-12, then run on the same cases (cross-field rules excluded): "parity" = Ajv verdict equals the library verdict. Type inference is checked by `tsc` with `Equal<>` assertions (a deliberately wrong assertion fails, so the check is live).

## 3. Results

### 3.1 Standard Webhooks spec (quotes in the sources file)

- Headers: `webhook-id`, `webhook-timestamp` (integer unix seconds), `webhook-signature` (space-delimited list, each `v1,<base64>`).
- Symmetric signature: `base64(HMAC-SHA256(key=secret, msg="msg_id.timestamp.payload"))`, secret `whsec_` + base64, 24 to 64 random bytes.
- Timestamp: the spec says only "within some allowable tolerance". The number is in the libraries: TS `WEBHOOK_TOLERANCE_IN_SECONDS = 300`, Go `var tolerance time.Duration = 5 * time.Minute`; both reject "too old" and "too new". Neither is configurable (TS is a `const`, Go's variable is unexported) - read from source.
- Idempotency: spec says use `webhook-id` as the key "(e.g. save the IDs in redis for 5 minutes)".
- Retries: "a retry schedule spanning multiple days, with an exponential backoff", plus jitter; example schedule immediately, 5 s, 5 min, 30 min, 2 h, 5 h, 10 h, 14 h, 20 h, 24 h. 2xx = success; 3xx = failure (do not follow); 410 = disable the endpoint; 429/502/504 = throttle; honour `retry-after`; timeout 15 to 30 s.
- Rotation: sign with the current and the old key, send both in `webhook-signature` space-delimited; the consumer tries each signature.
- Spec also says "Prefer asymmetric signature schemes over symmetric ones" (ed25519, `v2a`). Both official libs have an asymmetric class; not tested here (our spec scope was HMAC).

### 3.2 Webhook tests (all pass; 13 TS tests, 10 Go subtests)

| Test | TS official | TS hand | Go official | Go hand |
|---|---|---|---|---|
| Flipped signature, wrong secret, tampered body, missing headers: 401 | pass | pass | pass | pass |
| Timestamp now-301 s rejected, now-295 s accepted, now+301 s rejected | pass | pass | pass | pass |
| Same `webhook-id` x3 sequential, x10 concurrent: 1 side effect, rest 200 | pass (11 dups) | pass | pass | pass |
| Rotation: header signed with [new, old]; verifies with new only and with old only; header signed with new only fails with old only | pass | pass | pass | pass |
| Receiver down, up at 2.3 s: attempts / delivered at / side effects | 4 / 2885 ms / 1 | 4 / 2825 ms / 1 | 4 / 2858 ms / 1 | 4 / 2861 ms / 1 |
| Receiver commits then answers 500: sender retries, still 1 side effect, 1 duplicate | pass | pass | pass | pass |

Down/up detail: attempts at about 0, 0.4, 1.2 and 2.8 s (inferred from the backoff 400, 800, 1600 ms; delivery measured at 2.83 to 2.89 s); the first three were connection errors (code 0), the fourth got 200. Timestamps differ between attempts (checked), the id does not. Other TS tests: 410 marks the message dead after 1 attempt; a 302 is not followed and the message stays pending.

Cross-verify: 16 of 16 pairs pass (good body accepted, tampered body rejected). All four signers (TS official, TS hand, Go official, Go hand) produce a byte-identical header for the same input. A fixed vector (`msg_p5jXN8AQM9LWM0D4loKWxJek`, ts 1614265330, body `{"test": 2432232314}`) also gives the same signature from `openssl dgst -sha256 -mac HMAC` (`v1,ELhqG0Ku1gwOc1f4jyKdp3SFGFLAOdJ9bvpWLciCakI=`), a third independent implementation.

Notes from building them:
- The official verifiers take one secret. They loop over the signatures in the header but not over secrets. For rotation on the receiver, our wrapper loops over secrets (`for s in secrets: new Webhook(s).verify(...)`). The official signers also emit one signature; for rotation the sender calls `sign()` once per secret and joins with a space. Both are 3 to 5 lines; both are our code, not the library's.
- Official verify needs the raw body bytes. Re-serialised JSON would fail (the spec warns about this).
- Hand-written HMAC: about 12 lines per language for sign, 15 to 20 for verify with tolerance and constant-time compare. It matched the official output in every pair. The official libs add: the `whsec_` parsing, header-case handling, and the ed25519 path.

### 3.3 Outbox vs queue (correctness only)

What the sources say (quotes in sources file):
- Standard Webhooks spec: does not name an outbox or queue. It only requires retry with backoff and that `webhook-id` stays stable.
- Svix, "How to add webhooks to your API product": "Write the event to a queue or an outbox table in the same transaction as the state change." and "Send webhooks from a queue-backed delivery worker, never inline from the request handler." So Svix accepts either, as long as the write is in the same transaction.
- Svix, "Webhook reliability": "Write the outgoing message to durable storage in the same database transaction as the change that caused it, then let a separate worker deliver it. This transactional outbox closes the gap where an application commits, crashes, and never sends the event".

Crash injection I ran (TS, SQLite; Go uses the same design, not injected separately):

| Crash point | Outbox (row in same tx) | Dual write (commit, then enqueue to a separate system) |
|---|---|---|
| Inside the transaction | measured: business row 0, outbox row 0 (atomic) | not applicable |
| After commit, before send | measured: row survives; a fresh worker on the same DB file delivered it: 1 side effect | by construction (inferred, not a measurement): nothing was enqueued in my script, so 0 deliveries is true by design; a crash between a DB commit and a call to another system loses the event unless something records it |
| After HTTP send, before "mark delivered" | measured: resent, 2 sends, receiver kept 1 side effect | same (at-least-once either way; inferred) |

Reading: the loss window exists only when the queue is a different system from the business DB. A queue job written in the same DB transaction (a DB-backed queue) has the same property as the outbox. A Redis queue (BullMQ, area 5) cannot join a SQLite transaction, so it has the dual-write window unless a relay reads an outbox table and enqueues. Not measured: throughput, multi-worker leasing (my worker is single; two workers would double-send and rely on receiver dedup), and Mongo (outbox on Mongo needs a transaction, which needs a replica set; better-auth's Mongo page says a standalone server does not support transactions).

### 3.4 Auth sources (quotes in sources file)

- RFC 7519 4.1.4: `exp` "MUST NOT be accepted for processing" on or after expiry.
- RFC 8725: 2.1 describes `alg=none` and RS256-to-HS256 confusion; 3.1 "Libraries MUST enable the caller to specify a supported set of algorithms and MUST NOT use any other algorithms"; 3.3 reject the whole JWT if any crypto operation fails; 3.8 validate issuer/keys; 3.9 validate audience, reject if missing.
- OWASP JWT cheat sheet: make sure `"alg":"none"` is not accepted; "hardcode the accepted algorithms and do not mix public-key digital signatures algorithms and MAC algorithms".
- OWASP Password Storage: Argon2id minimum m=19456 (19 MiB), t=2, p=1 (also m=47104,t=1,p=1; m=12288,t=3; m=9216,t=4; m=7168,t=5, all p=1); bcrypt only for legacy, work factor 10 or more, 72-byte password limit; hash should take under one second.
- RFC 9700 4.14.2 (OAuth BCP, not JWT-specific): rotation with reuse detection: "it will revoke the active refresh token"; revocation on password change or logout is a MAY.

### 3.5 Auth tests

| Test | jose (TS) | golang-jwt v5 | jwx v3 |
|---|---|---|---|
| Valid token accepted; expires exactly at +15 min (accepted at +899 s, rejected at +901 s) | pass | pass | pass |
| alg=none rejected | pass (`ERR_JOSE_ALG_NOT_ALLOWED`) | pass | pass |
| HS256 signed with the RSA public key PEM rejected | pass | pass | pass |
| Wrong aud, wrong iss, missing aud, other RSA key, wrong `typ`, tampered payload, missing `exp` rejected (with `exp` required) | 7/7 | 7/7 | 7/7 |
| Refresh: rotation, replay of an old token returns `reuse_detected`, whole family (3 tokens) revoked, newest token dead too | pass | pass | pass |
| Logout revokes family; refresh after logout rejected | pass | pass | pass |
| Concurrent refresh with the same token: exactly one succeeds, and the family ends with 0 live tokens | 20 rounds x 8 `worker_threads`, each with its own connection to a shared file DB: 20/20 rounds exactly 1 winner, 0 live tokens left | 5 runs x 16 goroutines: 1 ok, 15 reuse/revoked, 0 other errors, 0 live tokens left | same |
| One validator for HTTP middleware (401 `{"error":"unauthorized"}`, no data) and socket handshake (token in `auth.token` or `Authorization`) | pass | pass | (same `Service`, backend swappable) |

Observed library behaviour that matters:
- Missing `exp` is accepted by default in all three (each measured): jose (needs `requiredClaims: ['exp']`), golang-jwt (needs `WithExpirationRequired()`; default parser accepted a token without exp), jwx (needs `WithRequiredClaim("exp")`). My first Go run failed on exactly this for jwx. RFC 7519 makes `exp` optional, so this is by design; the validator config must require it.
- Algorithm confusion: with an allow-list (`algorithms: ['RS256']`, `WithValidMethods`, `jwa.RS256()`) all three reject both attacks. Without an allow-list: jose still rejects HS256 with an RSA key ("CryptoKey instances must be of type secret") and `none` ("alg none is not supported"); golang-jwt rejects `none` and rejects HS256 when the keyfunc returns `*rsa.PublicKey` ("HMAC verify expects []byte"), but ACCEPTS the HS256 token when the keyfunc returns the PEM as `[]byte` (negative control, `accepted=true`). The naive header-trusting verifier accepted both attack tokens.
- Logout limit (measured): after logout the refresh token is dead but the access token still validates until `exp`, up to 15 min. Closing that needs a denylist check or a `sid` lookup on every request; not built.
- A race I introduced and fixed: my first TS `refresh()` committed `used_at` and only then inserted the new token. With two processes, A commits, B detects reuse and revokes the family, then A inserts its new token with `revoked_at` NULL: a live token inside a revoked family. My first "concurrent" test could not see it (`node:sqlite` is synchronous, so the calls ran one after another). A deterministic replay of the old order reproduced it (1 live token left in the revoked family); the fix inserts the new token inside the same transaction, as the Go code did from the start. The final test uses real threads and asserts 0 live tokens. Any refresh implementation must put the rotation (mark used + insert new) in one transaction.
- Reuse detection revokes the newest legitimate token too, which is what RFC 9700 4.14.2 describes ("forcing the legitimate client to obtain a fresh authorization grant").

better-auth (docs only, not run; pages in sources file):
- Model: opaque server-side sessions in a session table with a cookie; "The session expires after 7 days by default." Its JWT plugin: "This plugin is not meant as a replacement for the session. It's meant to be used for services that require JWT tokens." and JWTs are "separate from Better Auth's primary session_token cookie".
- No refresh-token rotation or family reuse detection was found in the pages I searched (jwt, session-management, database, cookies). Absence in those pages is not proof. So the "15 min access + rotating refresh token family" design is not what better-auth ships by default; fitting it would mean a custom plugin or using better-auth only for users/passwords/OAuth.
- SQLite: supported (better-sqlite3 recommended; `node:sqlite` documented). Mongo: `@better-auth/mongo-adapter` 1.7.31; transactions need a replica set ("A standalone MongoDB server does not support transactions" and "Without transactions, an earlier write may remain if a later write fails"). `getMigrations` "only works with the built-in Kysely adapter", so the Mongo adapter has no built-in migration helper.
- Go: not applicable (TS only).

### 3.6 Password hash timing (ms per hash; 5 runs per config, each run = 3 warm-ups + 20 timed hashes; 1-minute loadavg per run: TS 30 to 124, Go 51 to 104)

Columns: median of the 5 run medians; range of the 5 run medians (min to max); lowest single hash seen (the least-loaded sample).

| Algorithm and params (OWASP) | Library | Median of run medians | Run-median range | Lowest single hash |
|---|---|---|---|---|
| argon2id m=19456,t=2,p=1 | `@node-rs/argon2` | 42.1 | 31.2 to 52.1 | 24.6 |
| argon2id m=19456,t=2,p=1 | `argon2` | 92.7 | 51.9 to 208.5 | 38.7 |
| argon2id m=19456,t=2,p=1 | Go x/crypto | 79.7 | 66.6 to 135.2 | 58.5 |
| argon2id m=47104,t=1,p=1 | `@node-rs/argon2` | 120.6 | 63.1 to 125.8 | 45.0 |
| argon2id m=47104,t=1,p=1 | `argon2` | 105.8 | 90.6 to 170.1 | 56.2 |
| argon2id m=47104,t=1,p=1 | Go x/crypto | 114.4 | 98.8 to 148.3 | 75.4 |
| bcrypt cost 10 | `bcrypt` (native) | 217.8 | 195.7 to 289.9 | 139.5 |
| bcrypt cost 10 | `bcryptjs` (pure JS) | 340.6 | 178.1 to 579.4 | 140.3 |
| bcrypt cost 10 | Go x/crypto | 133.1 | 125.6 to 148.4 | 108.4 |
| bcrypt cost 12 | `bcrypt` (native) | 1010.0 | 860.8 to 3250.0 | 543.1 |
| bcrypt cost 12 | Go x/crypto | 547.1 | 537.0 to 961.0 | 450.8 |

Reading: the machine was heavily loaded by other agents, so the run-medians spread up to 4x (`argon2` 52 to 209 ms) and a quiet-machine figure is closer to the "lowest single hash" column. Argon2id at the OWASP minimum (m=19456,t=2,p=1) stayed under 210 ms in every run median; bcrypt cost 10 under 580 ms; bcrypt cost 12 reached 1.0 s (native, under load) and was 450 to 540 ms at best, so cost 12 is near the OWASP "less than one second" guide on this Mac under load, while cost 10 and argon2id at minimum are well inside it. Differences between libraries smaller than the run-to-run range (for example `argon2` vs `@node-rs/argon2` at m=47104) are not meaningful. Why Go argon2 or `argon2` differ from `@node-rs/argon2` was not investigated. Memory per hash was not measured (argon2 allocates m KiB per hash, 19 MiB at the OWASP minimum, so 8 concurrent logins is about 152 MiB; inferred from the parameter).

bcrypt 72-byte limit (measured): `bcrypt` 6.0.0 and `bcryptjs` 3.0.3 accept a 100-byte password without error, and a hash of a 72-byte password verifies a 73-byte password (silent truncation). Go `x/crypto/bcrypt` returns `bcrypt: password length exceeds 72 bytes`. OWASP says to enforce the 72-byte limit yourself. A quick argon2id round-trip verify passes.

### 3.7 Validation (28 cases: 26 invalid with an expected error path, 2 valid)

| Library | Valid accepted | Error at the right path | Missed | Error shape (path, code) | JSON Schema | Schema meta-valid / compiles | Parity with its own verdicts | Types from schema |
|---|---|---|---|---|---|---|---|---|
| zod 4.6.7 | 2/2 | 26/26 | none | `path` array, `code` (`too_small`, `invalid_format`, `custom`, `unrecognized_keys`), message | built in: `z.toJSONSchema(schema, {target:'draft-2020-12'})` | yes / yes | 25/26: `webhookUrl http://` is invalid in zod but valid in the emitted schema (the https-only `protocol` option is lost) | yes, exact unions and optionals |
| valibot 1.6.0 | 2/2 | 26/26 | none | `path` array of `{key}`, `type` (`min_length`, `regex`, `partial_check`, `strict_object`), message | separate package `@valibot/to-json-schema` | yes / yes | 26/26 | yes, exact |
| typebox 1.4.10 | 2/2 | 24/26 | the 2 cross-field rules (no refine in a JSON Schema; would be code outside the schema) | `instancePath` JSON pointer, `keyword` (`minLength`, `pattern`, `additionalProperties`), message; unknown key gives 2 errors (`schema is false` and `additionalProperties`) | the schema object is JSON Schema; no `$schema` key emitted | yes / yes | 26/26 | yes, exact (`Static<>`) |
| class-validator 0.15.1 | 2/2 | 25/26 | `regions[1]`: the error is on `regions`, not on item 1 (`each: true` reports at the array) | nested `ValidationError` tree with `constraints` map (`isLength`, `max`, `isUrl`); needs a flatten helper to get paths | separate package `class-validator-jsonschema` 5.2.0 | yes / yes after I put the class map under `definitions` (first try failed: "can't resolve reference #/definitions/LatLon") | 23/26: unknown keys not rejected in the schema (`additionalProperties` missing) and https-only lost | no: the class is hand-written, `@IsIn([...])` does not narrow `string` |
| go-playground/validator v10.30.6 | 2/2 | 24/26 | unknown JSON keys (caught by `json.Decoder.DisallowUnknownFields`, the message holds the key but no path) | `FieldError`: `Namespace()` path (with `RegisterTagNameFunc` for json names, `regions[1]` indexed), `Tag()` code | none; `invopop/jsonschema` v0.14.0 on the same struct emits no `maxLength`, `maximum`, `enum` or `pattern` (it reads `jsonschema:` tags, not `validate:`) | n/a | n/a | n/a (struct is the type) |
| ozzo-validation v4.7.0 | 2/2 | 23/26 | unknown keys (same as above) and `radiusKm: 0`: `Min(1.0)` skips zero values | `validation.Errors` map keyed by json name, nested maps, `Code()` e.g. `validation_max_less_equal_than_required` | none | n/a | n/a | n/a |

Findings behind the table:
- Cross-field rules (`maxMagnitude >= minMagnitude`; `webhookUrl` required when `notifyWebhook`) work in zod (`.check`), valibot (`partialCheck` + `forward`), class-validator (custom constraint, `@ValidateIf`), and in Go via a struct-level function (validator) or `validation.By` (ozzo). TypeBox cannot express them in the schema. None of the emitted JSON Schemas carry them (rule not expressed in 4 of 4 TS emitters).
- Go zero values: with plain fields a missing number or bool is indistinguishable from `0`/`false`. I used pointers (`*float64`, `*bool`) with `required`/`NotNil` so `lat: 0` is valid but a missing `lat` fails. ozzo's `Min`/`Max` skip empty values by default ("An empty value is considered valid. Please use the Required rule..."), which is why `radiusKm: 0` passed; it needs `.ValidateEmpty()` or `NotNil` plus a threshold with `ValidateEmpty`.
- Go decode errors (wrong type, unknown key) come from `encoding/json`, not from either validation library. `UnmarshalTypeError.Field` gives a path for wrong types; unknown keys give only `json: unknown field "role"`.
- Count: 23 leaf values counted by script (arrays count as one leaf).
- Types: zod, valibot, TypeBox give the TS type from the schema (`tsc` exit 0 on exact-type assertions for the severity union, nested locale union and optional url). class-validator does not.

Indicative speed (tinybench 6.2.5 on the shared Mac, two runs agree within about 10%; valid payload / 2-error payload, ops/s): zod 4 119k / 102k; valibot 165k / 139k; typebox `Value.Check` 11k / 106k; typebox `Compile().Check` 771k / 1.52M; class-validator + class-transformer 11k / 12k. TypeBox `Value.Check` is 10x slower on the valid payload than on the invalid one in both runs; I did not find the reason. Go (`go test -bench`, `-count 3`, validate only on a decoded struct): validator 11.6 to 19.6 us/op, 1.4 KB, 64 allocs; ozzo 53 to 82 us/op, 11.5 KB, 234 allocs (allocations are deterministic, time is noisy). Indicative only, not a ranking: the gaps between zod and valibot are inside the noise of the machine.

## 4. Repo health (from `docs/research/repo-health.md`, not remeasured)

| Repo | Latest release | Absence factor | Scorecard | Issue first response (h, median / mean) | Releases in window |
|---|---|---|---|---|---|
| standard-webhooks/standard-webhooks | 2026-12-04 | 1 (81 commits, 20 authors) | 5.5 | 44.5 / 2925.1 | 7 |
| svix/svix-webhooks | 2026-12-15 | 2 | 6.4 | 35.4 / 1006.8 | 54 |
| panva/jose | 2026-12-08 | 1 | 8.1 | 2.1 / 7.5 | 22 |
| golang-jwt/jwt | 2026-11-30 | 2 | 8.1 | 7.8 / 299 | 2 |
| lestrrat-go/jwx | 2026-12-05 | 1 | 5.8 | 9.5 / 26.2 | 20 |
| better-auth/better-auth | 2026-12-18 | 2 | not scanned | 15.7 / 131.7 | 158 |
| colinhacks/zod | 2026-10-12 | 1 | 5.5 | 33.6 / 194 | 24 |
| open-circle/valibot | 2026-12-04 | 1 | not scanned | 71 / 687.1 | 16 |
| sinclairzx81/typebox | none (126 tags) | 1 | 5.1 | 6 / 492.2 | 0 releases, 126 tags |
| typestack/class-validator | 2026-02-26 | 2 | 4.7 | 595 / 2472.6 | 3 |
| go-playground/validator | 2026-11-02 | 9 | 5.3 | 33 / 558.2 | 7 |
| go-ozzo/ozzo-validation | 2026-12-18 | 1 | 5.9 | 183.6 / 1591.1 | 6 |

Not in repo-health: `argon2`, `@node-rs/argon2`, `bcrypt`, `golang.org/x/crypto`, `invopop/jsonschema`, `class-validator-jsonschema`, `@valibot/to-json-schema`. Their versions are recorded above but their health was not measured.

## 5. Data favors (one line per question)

- Official Standard Webhooks libs vs hand-written HMAC: no difference found in output; all 4 signers gave identical bytes and 16 of 16 cross-language pairs verified. The official libs added only parsing and header handling; both lack multi-secret rotation, which was 3 to 5 lines of our code.
- Outgoing delivery design: data favors writing the event in the same DB transaction as the state change (outbox table or DB-backed queue) because Svix's guides say so ("Write the event to a queue or an outbox table in the same transaction as the state change.") and my two measured outbox rows held: rollback inside the transaction left 0 business and 0 outbox rows, and a row committed before a crash was delivered by a fresh worker after restart. The loss in the dual-write case is inferred, not measured.
- jose vs golang-jwt vs jwx: no difference found in attack rejection once an algorithm allow-list, `iss`, `aud` and required `exp` are set; all three accept a token without `exp` by default (measured), and golang-jwt accepted HS256-with-PEM-bytes when no allow-list was set.
- better-auth for "own JWT + refresh": data favors not using its session model as the refresh design, because its docs describe opaque DB sessions and say the JWT plugin "is not meant as a replacement for the session", and I found no refresh rotation or reuse detection in the pages read. It does support SQLite and Mongo adapters.
- Argon2id vs bcrypt at OWASP settings: argon2id at the minimum had run-medians of 31 to 209 ms against 126 to 580 ms for bcrypt cost 10 (5 runs, loaded machine), so both fit the one-second guide, bcrypt cost 12 does not reliably (1.0 s native under load); bcrypt needs a 72-byte limit enforced by us in Node (silent truncation observed), Go's library errors.
- Validation, TS: data favors zod 4 or valibot for fewest misses (26/26) with types inferred from the schema; valibot's emitted JSON Schema matched its own verdicts 26/26 and zod's 25/26 (https-only rule lost). TypeBox gives the most native JSON Schema and exact types but cannot hold cross-field rules (24/26). class-validator had the weakest result (types not inferred, 25/26, schema parity 23/26).
- Validation, Go: data favors go-playground/validator on correctness (24/26 vs 23/26; ozzo's `Min`/`Max` skip empty values, so `radiusKm: 0` passed); both needed `DisallowUnknownFields` for unknown keys; neither Go library emits JSON Schema. Speed numbers are indicative only and not used here.

## 6. Open questions and limits

- Timings were taken on a loaded machine (loadavg 34 to 82). Hash run-medians moved up to 4x between runs. Rerun on a quiet machine before using them to set a cost parameter.
- standardwebhooks.com (landing page) was fetched, HTTP 200; the spec text used is the file in the GitHub repo.
- Ports: the in-process test servers listen on 127.0.0.1 with OS-assigned ephemeral ports (not pinned to 56300-56399); each lives a few seconds and no Docker containers were used. A collision with another agent is possible but did not happen.
- Not tested: asymmetric (ed25519) webhooks, Svix libraries, SSRF protection on outgoing URLs (the spec calls it out), jitter, endpoint auto-disable after repeated failure, multi-worker outbox leasing, outbox on MongoDB, 429/`retry-after` handling.
- Not tested for auth: real Socket.IO handshake (websocket area), denylist for access tokens after logout, key rotation/JWKS (`kid`), `bcrypt` or `argon2` through a real login endpoint, better-auth run (docs only).
- JSON Schema parity covers 26 cases, not a fuzz; cross-field rules are excluded from parity because no emitter expresses them. OpenAPI 3.1 uses JSON Schema 2020-12, so a 2020-12-valid schema is the relevant check, but I did not build an OpenAPI document.
- I did not examine why TypeBox `Value.Check` is slow on valid input or why Go argon2 is slower than `@node-rs/argon2`.
- Go side of the crash-injection table was not run separately (the design is the same code shape).
- Two Svix pages (retries, reliability) were read as converted text; the `svix.com/blog/transactional-outbox/` URL returned 404.

## Reviewer notes (main session, 2026-12-20)

Rerun by the main session while 2 other agents ran (load average 33 to 50):
- `auth/go`: `go test ./... -count=1` ok. `auth/ts`: 7 of 7 pass.
- `webhooks/go`: ok.
- `webhooks/ts`: 7 runs in total, 6 with 13 of 13 passing and 1 with 12 of 13 (the first run). The failing test's output was not captured, so the test name is unknown. Likely a timing-sensitive test (retry delays or concurrency) on a heavily loaded machine; this is inferred, not confirmed. Rerun it on a quiet machine before relying on it, and look for tests that assert on wall-clock timing.
