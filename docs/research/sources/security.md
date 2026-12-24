# Sources: security (webhooks, auth, validation)

Fetch date for every entry: 2026-12-19. Every quote below is checked by `spikes/security/sources.py` against the raw file saved in `spikes/security/results/raw/` (whitespace normalised, HTML converted to text; the script exits 1 if a quote is missing). Raw files are gitignored; fetch commands are in `spikes/security/fetch.sh`. Code formatting (backticks) is kept only where the raw file had it.


## Standard Webhooks specification v1.0.0
URL: https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md (raw file fetched) (fetched 2026-12-19). Used for: Headers, signature scheme, tolerance, retries, rotation, idempotency (webhooks area).
- (Webhook headers (sending metadata to consumers)) "All of the headers should be prefixed with `webhook-` and follow the exact naming as below."
- (Webhook headers (sending metadata to consumers)) "`webhook-id`: the unique webhook identifier described in the sections above."
- (Webhook headers (sending metadata to consumers)) "`webhook-timestamp`: integer unix timestamp (seconds since epoch)."
- (Webhook headers (sending metadata to consumers)) "`webhook-signature`: the signature(s) of this webhook."
- (Signature scheme) "the message's: ID, timestamp and body are concatenated (delimited by full-stops) and then signed."
- (Signature scheme) "Symmetric signatures: `msg_id.timestamp.payload`"
- (Symmetric signatures) "signature = base64(HMAC-SHA256(key=secret, msg="msg_id.timestamp.payload"))"
- (Signature scheme) "Random. Between 24 bytes (192 bits) and 64 bytes (512 bits)"
- (Webhook headers (sending metadata to consumers)) "The signature header is a space delimited list of signatures associated with this webhook. The reason it is a list, and not just one signature is to support zero downtime secret rotation."
- (Webhook headers (sending metadata to consumers)) "the webhook is signed both using the current key, and using an old key (for a set period of time), and both signatures are sent, space delimited, in the `webhook-signature` header."
- (Verifying signatures) "use a constant time comparison function to compare the calculated with the expected signature."
- (Verifying signatures) "Make sure to verify the `webhook-timestamp` header has a timestamp that is within some allowable tolerance of the current timestamp to prevent replay attacks."
- (Verifying signatures) "Use the `webhook-id` header as an idempotency key to prevent accidentally processing the same webhook more than once (e.g. save the IDs in redis for 5 minutes)."
- (Webhook metadata) "Every time an attempt is retried the timestamp of the attempt is updated, while the timestamp of the original event remains the same."
- (Webhook metadata) "The unique identifier is a unique identifier associated with a specific event triggered, and it remains the same no matter how many times a webhook that has failed is retried."
- (Signature scheme) "it's important to make sure that the payload sent is the same as the payload signed."
- (Deliverability and reliability) "It's recommended to retry delivery following a retry schedule spanning multiple days, with an exponential backoff. It's recommended to also add some level of random jitter"
- (Deliverability and reliability) "In some cases, webhook delivery may fail consistently over a long period of time. In that scenario it is important to both: notify the consumers using other channels (e.g. email), and is recommended to disable future delivery to the endpoint."
- (Delivery success and failure) "A webhook delivery is considered successful if it was responded to with a `2xx` status code (status codes 200-299)"
- (Delivery success and failure) "`3xx`: Failure. Following redirects causes unnecessary load on both the sender and the receiver"
- (Delivery success and failure) "`410 Gone`: This is an indication by the server that it's no longer interested in receiving webhooks from this source. Sender should disable the webhook endpoint, and stop sending it messages."
- (Delivery success and failure) "some responses may also include a `retry-after` header (e.g. `503 Service Unavailable`), which should be taken into consideration when scheduling the next attempt."
- (Request timeouts) "A recommended request timeout value for webhooks is somewhere between 15 and 30s."
- (Server side request forgery (SSRF)) "Webhooks implementations are especially vulnerable to SSRF as they let their consumers (customers) add any URLs they want, which will be called from the internal webhook system."
- (Additional considerations:) "Prefer asymmetric signature schemes over symmetric ones. Weigh the performance benefits of symmetric signatures against their security drawbacks."

## standardwebhooks.com landing page
URL: https://www.standardwebhooks.com/ (fetched 2026-12-19). Used for: Confirms the spec site and its role.
- (Why Standard Webhooks?) "Standard Webhooks is a set of open source tools and guidelines to send webhooks easily, securely and reliably."

## standardwebhooks (npm) 1.4.2, dist/index.js
URL: https://www.npmjs.com/package/standardwebhooks (installed file read) (fetched 2026-12-19). Used for: Official TS verifier behaviour: tolerance, rotation handling, constant-time compare.
- (source) "const WEBHOOK_TOLERANCE_IN_SECONDS = 300;"
- (source) "if (now - timestamp > WEBHOOK_TOLERANCE_IN_SECONDS) throw new WebhookVerificationError("Message timestamp too old");"
- (source) "if (timestamp > now + WEBHOOK_TOLERANCE_IN_SECONDS) throw new WebhookVerificationError("Message timestamp too new");"
- (source) "if (!msgSignature.split(" ").some((versionedSignature) => timingSafeEqual("

## standard-webhooks Go library v1.4.2, webhook.go
URL: https://github.com/standard-webhooks/standard-webhooks/tree/main/libraries/go (module cache file read) (fetched 2026-12-19). Used for: Official Go verifier behaviour.
- (source) "var tolerance time.Duration = 5 * time.Minute"
- (source) "for _, versionedSignature := range strings.Split(msgSignature, " ") {"
- (source) "if hmac.Equal([]byte(versionedSignature), []byte(expectedSignature)) {"

## Svix: How to add webhooks to your API product
URL: https://www.svix.com/resources/guides/add-webhooks-to-your-api/ (fetched 2026-12-19). Used for: Outbox vs queue (outgoing webhooks).
- (Deliver from a queue, with retries) "Never send webhooks inline in the request that triggered the event. Write the event to a queue or an outbox table in the same transaction as the state change."
- (What should I use to send webhooks to my customers?) "Send webhooks from a queue-backed delivery worker, never inline from the request handler."
- (Sign every payload) "Support secret rotation by signing with both old and new secrets during a grace window."
- (Deliver from a queue, with retries) "Retries mean delivery is at-least-once ."

## Svix: Webhook reliability, a practical guide
URL: https://www.svix.com/resources/guides/webhook-reliability/ (fetched 2026-12-19). Used for: Outbox recommendation, receiver idempotency.
- (Record the event before sending it) "Write the outgoing message to durable storage in the same database transaction as the change that caused it, then let a separate worker deliver it. This transactional outbox closes the gap where an application commits, crashes, and never sends the event"
- (What a reliable receiver does) "Deduplicate on the event ID. The sender cannot tell a lost response from a lost request, so the same event will eventually arrive twice. Store processed IDs behind a unique constraint and skip repeats"
- (What a reliable receiver does) "Verify the signature, write the event to a queue or a table, return 200 , and do the real work in a background queue ."

## Svix docs: Retries
URL: https://docs.svix.com/retries (fetched 2026-12-19). Used for: Retry schedule of a hosted sender (compare only).
- (Retry Schedule) "Svix attempts to deliver each webhook message based on a retry schedule with exponential backoff."

## RFC 7519, JSON Web Token (JWT)
URL: https://www.rfc-editor.org/rfc/rfc7519 (fetched 2026-12-19). Used for: exp claim processing rule.
- (4.1.4.  "exp" (Expiration Time) Claim) "The "exp" (expiration time) claim identifies the expiration time on or after which the JWT MUST NOT be accepted for processing."

## RFC 8725, JSON Web Token Best Current Practices
URL: https://www.rfc-editor.org/rfc/rfc8725 (fetched 2026-12-19). Used for: Algorithm and claim validation rules (auth area).
- (2.1.  Weak Signatures and Insufficient Signature Validation) "The algorithm can be changed to "none" by an attacker, and some libraries would trust this value and "validate" the JWT without checking any signature."
- (2.1.  Weak Signatures and Insufficient Signature Validation) "An "RS256" (RSA, 2048 bit) parameter value can be changed into "HS256" (HMAC, SHA-256), and some libraries would try to validate the signature using HMAC-SHA256 and using the RSA public key as the HMAC shared secret"
- (3.1.  Perform Algorithm Verification) "Libraries MUST enable the caller to specify a supported set of algorithms and MUST NOT use any other algorithms when performing cryptographic operations."
- (3.1.  Perform Algorithm Verification) "Moreover, each key MUST be used with exactly one algorithm, and this MUST be checked when the cryptographic operation is performed."
- (3.3.  Validate All Cryptographic Operations) "All cryptographic operations used in the JWT MUST be validated and the entire JWT MUST be rejected if any of them fail to validate."
- (3.8.  Validate Issuer and Subject) "When a JWT contains an "iss" (issuer) claim, the application MUST validate that the cryptographic keys used for the cryptographic operations in the JWT belong to the issuer."
- (3.9.  Use and Validate Audience) "the relying party or application MUST validate the audience value, and if the audience value is not present or not associated with the recipient, it MUST reject the JWT."

## RFC 9700, Best Current Practice for OAuth 2.0 Security (refresh token protection)
URL: https://www.rfc-editor.org/rfc/rfc9700 (fetched 2026-12-19). Used for: Refresh token rotation and reuse detection.
- (4.14.2.  Recommendations) "the authorization server issues a new refresh token with every access token refresh response. The previous refresh token is invalidated, but information about the relationship is retained by the authorization server."
- (4.14.2.  Recommendations) "The authorization server cannot determine which party submitted the invalid refresh token, but it will revoke the active refresh token."
- (4.14.2.  Recommendations) "Authorization servers MAY revoke refresh tokens automatically in case of a security event, such as: * password change or * logout at the authorization server."

## OWASP Password Storage Cheat Sheet
URL: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html (source: raw GitHub markdown) (fetched 2026-12-19). Used for: Argon2id and bcrypt parameters.
- (Introduction) "Use [Argon2id](#argon2id) with a minimum configuration of 19 MiB of memory, an iteration count of 2, and 1 degree of parallelism."
- (Introduction) "For legacy systems using [bcrypt](#bcrypt), use a work factor of 10 or more and with a password limit of 72 bytes."
- (Argon2id) "m=47104 (46 MiB), t=1, p=1 (Do not use with Argon2i)"
- (Argon2id) "m=19456 (19 MiB), t=2, p=1 (Do not use with Argon2i)"
- (bcrypt) "The work factor should be as large as verification server performance will allow, with a minimum of 10."
- (Input Limits of bcrypt) "you should enforce a maximum password length of 72 bytes"
- (Using Work Factors) "As a general rule, calculating a hash should take less than one second."

## OWASP JSON Web Token Cheat Sheet
URL: https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html (source: raw GitHub markdown) (fetched 2026-12-19). Used for: none and key confusion mitigations.
- (Unsecured JWTs) "Make sure that `"alg":"none"` is not accepted by your JWT parser."
- (Key type confusion) "if possible, hardcode the accepted algorithms and do not mix public-key digital signatures algorithms and MAC algorithms."

## Better Auth docs: JWT plugin
URL: https://www.better-auth.com/docs/plugins/jwt (fetched 2026-12-19). Used for: Fit of better-auth for own JWT + refresh.
- (JWT) "This plugin is not meant as a replacement for the session. It's meant to be used for services that require JWT tokens."
- (JWT) "They are separate from Better Auth's primary session_token cookie."

## Better Auth docs: Session management
URL: https://www.better-auth.com/docs/concepts/session-management (fetched 2026-12-19). Used for: Session model.
- (Session Expiration) "The session expires after 7 days by default."

## Better Auth docs: MongoDB adapter
URL: https://www.better-auth.com/docs/adapters/mongo (fetched 2026-12-19). Used for: Mongo support and transactions.
- (Standalone server) "A standalone MongoDB server does not support transactions."
- (Standalone server) "Without transactions, an earlier write may remain if a later write fails."

## Better Auth docs: SQLite adapter
URL: https://www.better-auth.com/docs/adapters/sqlite (fetched 2026-12-19). Used for: SQLite support.
- (Example Usage) "Better Auth supports multiple SQLite drivers."
- (Node.js Built-in SQLite (Release Candidate)) "The node:sqlite module is a Release Candidate as of Node.js 24.15.0."

## Better Auth docs: Database
URL: https://www.better-auth.com/docs/concepts/database (fetched 2026-12-19). Used for: Migrations scope.
- (Programmatic Migrations) "getMigrations only works with the built-in Kysely adapter (SQLite/D1, PostgreSQL, MySQL, MSSQL). It does not work with Prisma or Drizzle ORM adapters"

## ozzo-validation v4.7.0, minmax.go
URL: https://github.com/go-ozzo/ozzo-validation/blob/v4.7.0/minmax.go (module cache file read) (fetched 2026-12-19). Used for: Min/Max skip empty values.
- (source) "An empty value is considered valid. Please use the Required rule to make sure a value is not empty,"

## Not read
- Svix "transactional outbox" blog URL (https://www.svix.com/blog/transactional-outbox/) returned 404; the outbox claim comes from the two Svix guides above.
- standardwebhooks.com landing page was read (HTTP 200) but holds no spec detail; the spec file in the GitHub repo is the primary text.
- better-auth refresh-token behaviour: the pages above were searched for rotation and reuse detection; none was found in them (absence of evidence, not proof). better-auth was not run, docs only.
