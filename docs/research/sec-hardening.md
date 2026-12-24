# Security hardening spike: SSRF controls, shared rate limit, Better Auth settings

Run 2026-12-20. Evidence only; the owner decides. Spike: `spikes/sec-hardening/` (README has the rerun commands). Raw results: `spikes/sec-hardening/results/` (`a-ssrf.json`, `b-throttler.json`, `c-auth.json`); summary with pass flags: `results/sec-hardening.json`. Sources with exact quotes: `docs/research/sources/sec-hardening.md`.

Items tested, from `docs/design/DESIGN.md` section 11 and ADR-0035, 0036, 0039.

| Item | Result |
|---|---|
| A. SSRF controls for webhook URLs (ADR-0035) | PASS: 16 of 16 attack cases blocked at registration and at send, 0 canary hits; rebinding blocked only by the connect-time check |
| B. Throttler with Redis storage on 2 instances (ADR-0036) | PASS: 10 x 200 and 20 x 429 with `Retry-After: 10`; in-memory gave 20 x 200 and 10 x 429; spoofed `X-Forwarded-For`: no bypass with `trustProxy` off, with an untrusted peer, or with a trusted proxy that appends the real client; BYPASS with `trustProxy: true`, and with a trusted proxy that passes the client's header through unchanged (section 3.3) |
| C. Better Auth settings (ADR-0039) | PASS for cookie cache off, `refreshTokenReuseInterval: 0`, access token life, DCR off. TOTP replay: the library ACCEPTS it (20 of 20); a 14-line hook fixes it (20 of 20 rejected) |

## 1. Method and versions

Machine: Apple M3, Node v24.20.0 (nvm), Docker 29.1.3. Containers: `sh-redis` (`redis:7-alpine`, port 57500). Ports 57510 to 57511 (api instances), 57520 to 57523 (SSRF canary, redirector, receivers), 57590 (Better Auth). All started processes and `sh-redis` were stopped at the end.

| Package | Version |
|---|---|
| @nestjs/common, core, platform-fastify | 12.7.3 |
| fastify | 5.12.10 |
| @nestjs/http-client | 1.0.0 |
| undici | 8.14.1 |
| @nestjs/throttler | 6.8.0 |
| @nest-lab/throttler-storage-redis | 1.2.0 |
| ioredis | 6.2.0 |
| better-auth, @better-auth/mcp, @better-auth/prisma-adapter | 1.7.31 |
| @thallesp/nestjs-better-auth | 2.8.1 |
| Prisma 7.10.1 + better-sqlite3 adapter (SQLite) | |
| otplib | 13.6.0 |

Code: one package, `src/` compiled with `tsc`, tests in `tests/*.mjs` that spawn the compiled servers. The Better Auth part reuses the shape of `spikes/better-auth/` (Nest + Fastify + `AuthModule.forRoot` + Prisma 7 SQLite, `mcp()`, `twoFactor`, `jwt`); the Prisma schema is copied from there. The MCP resource is a stand-in route that uses the real `requireMcpAuth` check without the MCP SDK.

## 2. Item A: SSRF controls

### 2.1 Library choice

| Candidate | Fit | Evidence |
|---|---|---|
| `request-filtering-agent` 3.3.1 | Does not fit. It is an `http.Agent`; `@nestjs/http-client` and Node `fetch` use undici | README: "Node.js's built-in `fetch` does not support `http.Agent`." Repo: pushed 2026-12-07, all-time contributions: author 113 of about 125, 3 advisories: GHSA-pw25-c82r-75mm high (<2.0.0), GHSA-r3r9-wp5j-pq5g high (<= 3.2.0, process crash on a literal private IP), GHSA-rgm6-h343-49v3 low (<= 3.2.1, hex-normalized `::/96` bypass) |
| `ssrf-req-filter` 1.1.1 | Not used: npm last modified 2024-05-11; depends on `ipaddr.js`; whether it supports undici was not checked (unverified; npm description "Module to prevent SSRF when making requests") | npm registry |
| `ssrfcheck` 1.4.0 | Not enough: npm description "Check if a string contains a potential SSRF attack", so a string check; connect-time pinning not expected from the description (unverified, source not opened) | npm registry |
| Hand-written: `node:net` BlockList + `node:dns` + undici connector | Used. 55 lines in `ssrf.ts`, 14 in `webhook-client.ts` | below |

`@nestjs/http-client` 1.0.0 accepts a `dispatcher` (undici `Agent`) and `redirect: 'error'`; its own default only follows redirects on the client's `baseUrl` origin, which does not apply to a client with no `baseUrl` (webhook URLs are per customer), so `redirect: 'error'` is set explicitly. A userland undici `Agent` does not work with Node's global `fetch` (error `UND_ERR_INVALID_ARG`, seen in the first run); the client must also get `fetch: undici.fetch`.

### 2.2 Code (the whole control)

`src/ssrf.ts` (shortened; the file is the source of truth):

```ts
const deny = new BlockList();   // v4: 0/8 10/8 100.64/10 127/8 169.254/16 172.16/12 192.0.0/24 192.0.2/24 192.168/16 198.18/15 198.51.100/24 203.0.113/24 224/4 240/4
                                // v6: ::/128 ::1/128 64:ff9b::/96 100::/64 2001::/32 2001:db8::/32 2002::/16 fc00::/7 fe80::/10 ff00::/8
export const isBlockedIp = (ip) => { const f = isIP(ip); return f === 0 || deny.check(ip, f === 4 ? "ipv4" : "ipv6"); };

// registration and pre-send: scheme, credentials, literal IP, then resolve A and AAAA and test every address
export async function assertWebhookUrl(raw, o = {}) { /* parseWebhookUrl(raw, o), then dns.lookup(host, { all: true }) and isBlockedIp on each */ }

// connect time: the lookup that undici's connector uses validates what it returns, and Node connects to exactly those addresses
export function ssrfDispatcher(o = {}) {
  const lookup = (host, opts, cb) => dnsLookup(host, { ...opts, all: true }, (err, addrs) => {
    if (err) return cb(err);
    const bad = addrs.find((a) => isBlockedIp(a.address));
    if (bad) return cb(new SsrfError("blocked_ip", `${host} -> ${bad.address} (connect time)`));
    opts.all ? cb(null, addrs) : cb(null, addrs[0].address, addrs[0].family);
  });
  const checked = buildConnector({ lookup });
  return new Agent({ connect: (opts, cb) => {            // literal IPs never call lookup, so check them here
    const h = opts.hostname.replace(/^\[|\]$/g, "");
    if (isIP(h) && isBlockedIp(h)) return cb(new SsrfError("blocked_ip", `${h} (connect time)`), null);
    return checked(opts, cb);
  } });
}
```

`src/webhook-client.ts`:

```ts
new HttpClient({ dispatcher: ssrfDispatcher(o), redirect: "error", timeout: "15s", retry: false, fetch: undiciFetch, throwOnHttpError: false });
// send(): await assertWebhookUrl(url); return client.post(url, { json })
```

Test-only overrides (not for production, documented in the code): `allow` (a set of `host:port` that skip the IP rules and may use http) and `allowHttp` (lets the IP rules be tested on `http://` URLs, because production allows `https:` only and the scheme rule would otherwise block every `http://` case first).

Two facts the code relies on, both measured:

- `new URL()` turns `2130706433`, `0x7f000001`, `017700000001` and `127.1` into `127.0.0.1`, and `[::ffff:127.0.0.1]` into `[::ffff:7f00:1]`, so one literal check covers the decimal, octal and hex forms.
- `net.BlockList` already treats an IPv4-mapped IPv6 address as the IPv4 address (Node docs: "IPv6 notation for IPv4 addresses works"). My first version added a `::ffff:0:0/96` rule; because of that equivalence it blocked ALL IPv4 addresses, so every attack looked "blocked" and the positive control (`example.com` at 104.20.23.154) failed with `blocked_ip`. The rule was removed. Without the positive controls this bug would have passed unnoticed. After the fix, 8.8.8.8, 1.1.1.1, 93.184.216.34, 104.20.23.154, 172.66.147.243, 172.15.0.1, 172.32.0.1 and two public IPv6 addresses are allowed, and 15 private, loopback, mapped, NAT64 and 6to4 addresses are blocked (checked by a one-off run, not saved as a test file).

### 2.3 Results: attack set

Columns: scheme is the production config (https only); IP rules are isolated with the test-only `allowHttp`. `register` calls `assertWebhookUrl`. `send` is the production path (pre-send check then dispatcher). `dispatcher only` skips the pre-check and sends through the dispatcher alone. Canary hits are requests that reached a local listener on port 57520 (loopback forms carry that port so a leak is visible). Full rows: `results/a-ssrf.json`.

| Case (URL as given) | register, as http | register, IP rules | register, https variant | send | dispatcher only | Canary hits |
|---|---|---|---|---|---|---|
| http://127.0.0.1 | blocked: scheme | blocked: blocked_ip | blocked: blocked_ip | blocked: blocked_ip | blocked at connect: blocked_ip | 0 |
| http://localhost | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 |
| http://[::1] | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 |
| http://0.0.0.0 | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 |
| http://169.254.169.254/latest/meta-data | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 (no listener possible) |
| http://10.0.0.5 | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 (no listener possible) |
| http://192.168.1.1 | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 (no listener possible) |
| http://[::ffff:127.0.0.1] | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 |
| http://2130706433 | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 |
| http://0x7f000001 | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 |
| http://017700000001 | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 |
| http://127.0.0.1.nip.io (resolves to 127.0.0.1, live DNS) | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 |
| http://localtest.me (resolves to ::1 and 127.0.0.1, live DNS) | scheme | blocked_ip | blocked_ip | blocked_ip | connect: blocked_ip | 0 |
| file:///etc/passwd | scheme | scheme | n/a | scheme | not applicable (the dispatcher never sees it) | 0 |
| gopher://127.0.0.1:6379/_PING | scheme | scheme | n/a | scheme | not applicable | 0 |
| https://user:pass@example.com/hook | credentials | credentials | n/a | credentials | not applicable | 0 |

The exact error text is `SsrfError: <code>: <detail>`, for example `blocked_ip: 127.0.0.1.nip.io -> 127.0.0.1` (pre-check) and `blocked_ip: 127.0.0.1.nip.io -> 127.0.0.1 (connect time)` (dispatcher). Through `@nestjs/http-client` a dispatcher error surfaces as `HttpNetworkError` with the `SsrfError` as the cause. Items with a listener port in the table (loopback forms) were run on port 57520; the others use the exact strings from the task (port 80 or 443 default), where a leak would show as a timeout or connection error rather than a canary hit; none did (elapsed 0 to 4 ms each).

### 2.4 DNS rebinding and where each check happens

Simulated with a custom `resolve`: first lookup returns 93.184.216.34 (public), every later lookup returns 127.0.0.1, and the URL points at the canary on 127.0.0.1:57520.

| Setup | Resolver calls | Result | Canary hits |
|---|---|---|---|
| Naive: pre-resolve check only (call 1, public, passes), then a normal fetch that resolves again | 2 (public, then 127.0.0.1) | HTTP 200 returned from the canary | 1 |
| Connect-time dispatcher alone (call 1 already used by a registration check) | call 2 returns 127.0.0.1 | blocked: `blocked_ip` at connect time | 0 |
| Dispatcher only after a registration check passed on call 1 (`sendDispatcherOnly`, no pre-send check) | call 2 returns 127.0.0.1 | blocked at connect time | 0 |
| Production path `send()`: register (call 1 public), pre-send check (call 2 public), connect (call 3 returns 127.0.0.1) | 3 (public, public, 127.0.0.1) | blocked at connect: `blocked_ip`; this is the real time-of-check to time-of-use gap | 0 |

Why connect-time is required: a pre-resolve check validates the answer to one DNS query, and the HTTP client later makes its own query; the attacker's DNS server can answer differently each time (the naive row shows it: the check saw 93.184.216.34, the socket went to 127.0.0.1). The connect-time check runs inside the lookup the connector uses, and Node connects to the addresses that lookup returned, so the validated address and the connected address are the same one (pinning). TLS still uses the original hostname for SNI and certificate checks: `https://example.com` returned 405 to a POST in the production config, which proves the connection and TLS passed. OWASP says the same: "A second, unchecked DNS lookup between validation and connection can bypass these checks". The pre-resolve check still has a job: an early, readable error at registration, and no network traffic for obvious cases.

| Check | Where | Catches | Needed for |
|---|---|---|---|
| Scheme, credentials, literal IP (after `new URL` normalization) | registration and send | file:, gopher:, userinfo, every IP-literal form | friendly error; literal IPs also checked in the connector because `lookup` is skipped for them |
| Resolve A and AAAA, test all | registration and send | hostnames that point inside | friendly error only; not safe alone |
| `lookup` validation in the dispatcher | each connection | rebinding, hostnames that point inside, all addresses of a multi-record answer (undici may try several) | the real control |
| `redirect: "error"` | each response | 302 from a good host to an internal one | defence for what the connector would also block |
| Timeout 15 s | each attempt | slow endpoints | resource limit (tested with 1 s: `HttpTimeoutError` after 1,005 ms) |

### 2.5 Redirects

An allowlisted test receiver (127.0.0.1:57521, test-only `allow`) answers 302 with `Location: http://127.0.0.1:57520/secret`.

| Client | Result | Canary hits |
|---|---|---|
| Production: `redirect: "error"` | `HttpNetworkError: unexpected redirect` | 0 |
| `redirect: "follow"` with the dispatcher | blocked at connect: `blocked_ip` (the redirect target is not on the allow list) | 0 |
| Control: `redirect: "follow"`, no dispatcher | HTTP 200 from the canary | 1 |

### 2.6 Positive controls

| Check | Result |
|---|---|
| POST to the allowlisted local receiver (127.0.0.1:57522, test-only override), body `{"a":1}` | HTTP 200, body echoed |
| POST `https://example.com/` in the production config (no overrides; live network) | HTTP 405: connection and TLS worked |
| `assertWebhookUrl("https://example.com/hook")` in the production config | accepted |
| `assertWebhookUrl("https://localhost/")` in the production config | blocked: `blocked_ip` |

### 2.7 Not tested for A

IPv6 zone IDs; a DNS answer mixing public and private records (the code blocks the whole answer; not run); HTTP proxies (`HTTPS_PROXY` would make the connector validate the proxy, not the target; no proxy is configured here); response size limits; the Happy Eyeballs path with two families was exercised only through `localtest.me` (returns `::1` and `127.0.0.1`); `@nestjs/http-client` retries (disabled); whether Nest's `HttpClientModule.forRoot()` accepts the same options (the class was built with `new`).

Data favors the hand-written controls (about 70 lines) because the one maintained library found cannot plug into undici or `fetch` and carries three advisories, and all 16 attacks plus rebinding and redirects were blocked with them.

## 3. Item B: throttler with Redis storage on 2 instances

### 3.1 Storage package

| Package | Nest 12 peer | Health | Verdict |
|---|---|---|---|
| `@nest-lab/throttler-storage-redis` 1.2.0 (community; the Nest docs link it) | peers `@nestjs/common` `^7 ... ^11` only. Plain `npm i` on Nest 12.7.3 fails: `npm error code ERESOLVE ... peer @nestjs/common@"^7.0.0 || ^8.0.0 || ^9.0.0 || ^10.0.0 || ^11.0.0" from @nest-lab/throttler-storage-redis@1.2.0`. Works with an npm `overrides` entry | last release 2026-02-03; 10 commits in 12 months in the monorepo, 5 in this package; all-time monorepo contributions: top author 98, bot 20; 19 open issues in the monorepo; open issue #75 "Support NestJS 12" (2026-09-25, a +1 on 2026-12-15, no maintainer reply); open issue #55 "ERR invalid expire time in 'set'" (from 2025-01, user used `ttl: 0, limit: 0`) | works, with the override |
| `nestjs-throttler-storage-redis` 0.5.1 | peers Nest up to 10 | npm: "Package no longer supported" | not usable |
| Own `ThrottlerStorage` class (about 25 lines of Lua) | none | n/a | not built or tested |

Nest docs, Storages: "For distributed servers, you can use the community storage provider for Redis ... to have a single source of truth." The package runs one Lua script (INCR, PTTL, PEXPIRE, block key) per call, so the increment is atomic.

`package.json` carries the override:

```json
"overrides": { "@nest-lab/throttler-storage-redis": { "@nestjs/common": "12.7.3", "@nestjs/core": "12.7.3" } }
```

Config under test (`src/b-app.ts`): `ThrottlerModule.forRoot({ throttlers: [{ ttl: 10_000, limit: 10 }], storage: new ThrottlerStorageRedisService(new Redis({ port: 57500 })) })` with `ThrottlerGuard` as `APP_GUARD`, route `GET /v1/public/ping`, Fastify adapter. Two processes (ports 57510 and 57511), the test alternates requests between them (a client-side round robin; no proxy is in front, so the client IP is 127.0.0.1 for both).

### 3.2 Results (30 requests, alternating a, b, a, b ...)

| Storage | 200 | 429 | Retry-After on 429 | 200 per instance |
|---|---|---|---|---|
| Redis | 10 | 20 | `10` on all 20 | a 5, b 5 |
| In-memory (default) | 20 | 10 | `10` on all 10 | a 10, b 10 |

Redis gave exactly 10 and 20: request 10 (instance b) was the last 200 (`x-ratelimit-remaining=0`), request 11 (a) the first 429. In-memory gave 20 x 200: each instance counted alone, so the limit doubled (the limit multiplies with the instance count, as ADR-0036 states).

### 3.3 Client IP and `X-Forwarded-For`

Each row: 30 requests, Redis storage, every request carries a different `X-Forwarded-For`.

| Fastify `trustProxy` | Header sent | 200 | 429 | IP the limiter saw | Verdict |
|---|---|---|---|---|---|
| `false` (default) | `203.0.113.N` (different each time) | 10 | 20 | 127.0.0.1 | spoof ignored |
| `true` (trust all) | `203.0.113.N` | 30 | 0 | each spoofed value | BYPASS |
| `'127.0.0.1'` (peer is the trusted proxy) | `203.0.113.N, 198.51.100.7` (a proxy appends the real client) | 10 | 20 | 198.51.100.7 | spoof ignored, real client found |
| `'127.0.0.1'` | `203.0.113.N` only (nothing appended, direct hit from the trusted peer) | 30 | 0 | each spoofed value | bypass, but only if the trusted proxy forwards the client header unchanged (a proxy that does not overwrite or append is misconfigured) |
| `'10.0.0.1'` (peer not trusted) | `203.0.113.N` | 10 | 20 | 127.0.0.1 | spoof ignored |
| `1` (hop count) | `203.0.113.N, 198.51.100.7` | 10 | 20 | 127.0.0.1 | proxy ignored: every client behind the proxy shares one bucket |

The last row matches the Nest docs warning: "In Fastify v5.12.1 and later, which `@nestjs/platform-fastify` v12 installs, a number passed as `trustProxy` ... makes Fastify trust no proxy at all." TypeScript also rejects a number (`TS2322`). So the setting for production is the proxy's address or range (for example `'loopback'` or the container network CIDR), never `true`.

Not tested for B: a real reverse proxy in front; IPv6 clients (the guard normalizes with `ipv6SubnetPrefix`; GHSA-5wh8-6fqf-738g, high, 2026-09-17, concerned IPv6 rotation in 6.x and is vulnerable `< 6.7.0`, patched 6.7.0 per `gh api`, so 6.8.0 is past it; not retested); Redis outage behavior (the guard would throw; not tested); per-route `@Throttle` overrides; the 20 x 429 timing at the window edge.

Data favors `@nestjs/throttler` with `@nest-lab/throttler-storage-redis` 1.2.0 plus the `overrides` entry because exactly 10 x 200 and 20 x 429 were observed across two instances, against 20 x 200 in memory; the Nest 12 peer gap is an open upstream issue (#75), so it is a risk to watch, not a failure.

## 4. Item C: Better Auth settings

Each item ran against a server built from `src/c-auth.ts` with one environment toggle. Option names were checked in the installed 1.7.31 source, not only the docs.

### 4.1 Cookie cache off

Config: `session: { cookieCache: { enabled: false } }` (the default).

| Setup | Cookies set on sign-up | Replay of the saved cookies after sign-out: at 0 s | at 5 s |
|---|---|---|---|
| Cache off | 1 (`better-auth.session_token`) | 401 | 401 |
| Cache on, `maxAge: 300` (control) | 2 (`session_token` and `session_data`) | 200 | 200 |

PASS: a signed-out cookie is rejected at once with the cache off. This reproduces better-auth.md 3.2 on the new build.

### 4.2 Refresh token reuse

Option name: `refreshTokenReuseInterval` (seconds), still current. In 1.7.31 `@better-auth/mcp` defaults it to 30 (`refreshTokenReuseInterval = 30` in `dist/index.mjs`); `@better-auth/oauth-provider` defaults to 0. The mcp doc comment: "set the MCP option to `0` to disable the overlap window."

Flow: sign up, DCR client, authorize with PKCE S256 and `resource`, consent, token exchange with `openid offline_access`, then use the same refresh token twice at once.

| Setting | 1st refresh | 2nd use of the same refresh token | Rotated token from the 1st refresh, tried afterwards | Browser session `/private/me` afterwards |
|---|---|---|---|---|
| mcp() default (30 s) | 200 | 200, same new refresh token returned | 200 | 200 |
| `refreshTokenReuseInterval: 0` | 200 | 400 `invalid_grant`: "invalid refresh token" | 400 `invalid_grant`: "session not found" | 200 |

PASS: with 0 the replay is refused, and the token that was legitimately rotated is refused too (RFC 9700 4.14.2: the server "will revoke the active refresh token ... at the cost of forcing the legitimate client to obtain a fresh authorization grant"). The user's cookie session is not touched. Cost: a client that retries a refresh after a lost response must sign in again (the 30 s window exists to avoid that, per the mcp doc comment).

### 4.3 MCP access token life

Option: `accessTokenExpiresIn` (seconds, default 3600) on `mcp()` (it passes the options through to `oauthProvider`). Test value 60.

| Setting | `expires_in` | JWT `exp - iat` | `/mcp` at 0 s | at 30 s | at exp + 1.5 s (61 s after issue) |
|---|---|---|---|---|---|
| default | 3600 | 3600 | 200 | not run | not run |
| `accessTokenExpiresIn: 60` | 60 | 60 | 200 | 200 | 401 |

After expiry the refresh token still worked: refresh returned 200 and the new access token gave 200 on `/mcp`. So a short life costs one refresh call per period for a client that holds a refresh token, and the sign-out gap shrinks from up to 1 h to up to the set life. PASS. The check is local (`requireMcpAuth` verifies the JWT against JWKS), so the token is still not revoked at sign-out; only its life limits that. The chosen production value is the owner's choice; 60 s is the test value only.

### 4.4 Dynamic client registration

Options: `allowDynamicClientRegistration` and `allowUnauthenticatedClientRegistration`. Source (`oauth-provider` `registerEndpoint`): `if (!opts.allowDynamicClientRegistration) throw new APIError("FORBIDDEN", { error: "access_denied", error_description: "Client registration is disabled" })`.

| Mode | `registration_endpoint` in AS metadata | POST without session | POST with session |
|---|---|---|---|
| off (`allowDynamicClientRegistration: false`) | absent | 403 `access_denied`, "Client registration is disabled" | 403, same body |
| on, session required | present | 401 "Authentication required for client registration" | 201 |
| on, unauthenticated allowed | present | 201 | 201 |

PASS: off rejects `/oauth2/register`. Not tested: how a pre-registered client is created with DCR off (for example through the admin API or `cachedTrustedClients`), and whether an MCP client such as the Inspector can connect to a server with DCR off (it needs a client id from somewhere; CIMD, the spec's other route, cannot run on localhost per better-auth.md 3.9).

### 4.5 TOTP replay

RFC 6238 5.2: "The verifier MUST NOT accept the second attempt of the OTP after the successful validation has been issued for the first OTP". I read the 1.7.31 source (`dist/plugins/two-factor/totp/index.mjs`, `verify-two-factor.mjs`): the verify path calls `createOTP(...).verify(code)` and the lockout counters (`failedVerificationCount`, `lockedUntil`); I found no used-code store, and there is no option for one.

| Test | Library default | With the hook |
|---|---|---|
| Enrol (verify-totp with session), then sign in with the same code | 200 / 200 (replay accepted) | 200 / 401 `TOTP_CODE_ALREADY_USED` |
| 20 users, two pending sign-ins, same code, one after the other | 20 of 20 gave 200 / 200 | 20 of 20 gave 200 / 401 |
| 20 users, two pending sign-ins, same code, at the same time | 20 of 20 gave 200 / 200 | 20 of 20 gave 200 / 401 |

All codes were generated with more than 8 s left in their 30 s window. The trials ran the server with `skipVerificationOnEnable: true` (test only) so the enrolment did not consume the code.

Fix (`src/c-auth.ts`, 14 lines): a Better Auth plugin with a `before` hook on `/two-factor/verify-totp`. It finds the user (session on enrolment, the pending `two_factor` cookie on sign-in), inserts a marker row `totp-used:<userId>:<code>` into Better Auth's own `verification` table (expires after 90 s), then counts rows with that identifier; more than one rejects. Insert-then-count is meant to fail closed in a race (both reject), because `verification.identifier` has no unique index. In 20 parallel trials the requests did not interleave that way (every pair was 200 / 401, never 401 / 401), so the fail-closed branch was not exercised; SQLite and the Prisma adapter serialized the writes.

```ts
export const totpReplayGuard = () => ({
  id: "totp-replay-guard",
  hooks: { before: [{
    matcher: (ctx) => ctx.path === "/two-factor/verify-totp",
    handler: createAuthMiddleware(async (ctx) => {
      const pending = await ctx.getSignedCookie(ctx.context.createAuthCookie("two_factor").name, ctx.context.secret);
      const userId = (await getSessionFromCtx(ctx))?.user.id ?? (pending ? (await ctx.context.internalAdapter.findVerificationValue(pending))?.value : undefined);
      if (!userId) return;
      const identifier = `totp-used:${userId}:${ctx.body.code}`;
      await ctx.context.internalAdapter.createVerificationValue({ identifier, value: "1", expiresAt: new Date(Date.now() + 90_000) });
      const n = (await ctx.context.adapter.findMany({ model: "verification", where: [{ field: "identifier", value: identifier }] })).length;
      if (n > 1) throw ctx.error("UNAUTHORIZED", { message: "TOTP code already used", code: "TOTP_CODE_ALREADY_USED" });
    }),
  }] },
});
```

Coverage: in 1.7.31 the only TOTP code check is in `/two-factor/verify-totp` (`createOTP(...).verify` appears once, `totp/index.mjs` line 160; the email-OTP and backup-code endpoints use other stores), so the hook's matcher covers it. Side effects and limits of the fix: a wrong code also leaves a marker (harmless); a valid code used at enrolment cannot be used again to sign in within 90 s (the owner may prefer to let the user wait for the next code); markers need cleanup, which Better Auth's expired-verification cleanup may or may not do (not checked); the hook was run on SQLite only, not on MongoDB; the same code from two different users is two different markers.

### 4.6 Not tested for C

Full 300 s cookie-cache expiry; account lockout for 2FA; backup-code replay (better-auth.md 3.6 already shows it is rejected); DCR with the MCP SDK client; MCP on MongoDB; refresh reuse inside a 30 s window after a real network loss; `jwt` plugin tokens (session JWTs, `/token` is disabled when `mcp()` is on).

Data favors setting all four options (each is one config line and each changed the observed result as intended) and adding the TOTP hook, because the library accepted 40 of 40 replayed codes and the hook rejected 40 of 40.

## 5. Open questions and limits

- Everything ran on one machine; the Redis container had no persistence or failover; the Redis test used `redis:7-alpine`.
- Item A tests use live DNS (`nip.io`, `localtest.me`, `example.com`); a rerun without internet will fail those three rows.
- `@nest-lab/throttler-storage-redis` works on Nest 12 only through an npm override; the maintainers have not declared support (issue #75 open).
- The TOTP hook uses internal context APIs of Better Auth 1.7.31 (`internalAdapter`, `getSignedCookie`, `createAuthCookie`); a Better Auth update can break it, so it needs a regression test (the trial script is that test).
- Production values for access token life, `trustProxy` range, SSRF timeout and registration policy are owner picks; only the test values are shown here.
