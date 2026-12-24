# Sources: sec-hardening (SSRF, throttler, Better Auth settings)

Fetch date for every entry: 2026-12-20 (raw files fetched with curl from rfc-editor.org and raw.githubusercontent.com; package files read from `spikes/sec-hardening/node_modules`). Quotes are exact text.

## OWASP Server-Side Request Forgery Prevention Cheat Sheet
URL: https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.md. Used for: why the connect-time check is required.
- (Domain name validation) "Domain allowlisting alone does not prevent DNS rebinding. Validate the resolved destination IP addresses against the application's permitted networks, then ensure the HTTP client connects only to validated addresses. A second, unchecked DNS lookup between validation and connection can bypass these checks"
- (Domain name validation) "Use an HTTP client mechanism that connects to the validated IP while preserving the original hostname for the HTTP `Host` header, TLS Server Name Indication (SNI), and certificate verification"

## Node.js net.BlockList
URL: https://raw.githubusercontent.com/nodejs/node/main/doc/api/net.md. Used for: IPv4-mapped addresses match IPv4 rules (so no `::ffff:0:0/96` rule).
- (blockList.check) "// IPv6 notation for IPv4 addresses works:" followed by `blockList.check('::ffff:123.123.123.123', 'ipv6')); // Prints: true`

## undici Client docs
URL: https://raw.githubusercontent.com/nodejs/undici/main/docs/docs/api/Client.md. Used for: the `connect.lookup` hook.
- (Custom DNS lookup example) `connect: { lookup (hostname, options, callback) { dns.lookup(hostname, { ...options, family: 4 }, callback) } }`

## request-filtering-agent README and advisories
URL: https://github.com/azu/request-filtering-agent (README raw; advisories through `gh api repos/azu/request-filtering-agent/security-advisories`). Used for: why the library does not fit.
- (README) "Node.js's built-in `fetch` does not support `http.Agent`."
- (Advisories) GHSA-pw25-c82r-75mm high, 2025-08-25, "SSRF Bypass via HTTPS Requests to 127.0.0.1 in request-filtering-agent v1.x"; GHSA-r3r9-wp5j-pq5g high, 2026-06-29, "Synchronous throw from createConnection() for literal private-IP hosts bypasses req.on('error'), crashing the Node.js process"; GHSA-rgm6-h343-49v3 low, 2026-11-19, "Hex-normalized ::/96 addresses bypass SSRF filter due to ipaddr.js range omission"

## @nestjs/http-client 1.0.0 (package files)
Path: `node_modules/@nestjs/http-client/dist/interfaces/http-client-options.interface.d.ts`. Used for: `dispatcher` and `redirect` options.
- "How 3xx responses are handled. Default: with a `baseUrl`, redirects are followed on the client's origin only, and one to another origin fails with `HttpNetworkError`; without one, fetch's `follow`."
- "Connection pool, proxy or TLS settings (an undici `Agent` or `ProxyAgent`)."

## Nest docs: rate limiting
URL: https://raw.githubusercontent.com/nestjs/docs.nestjs.com/master/content/security/rate-limiting.md. Used for: storages and `trustProxy`.
- (Storages) "For distributed servers, you can use the community storage provider for [Redis](https://github.com/jmcdo29/nest-lab/tree/main/packages/throttler-storage-redis) to have a single source of truth."
- (Proxies) "In Fastify v5.12.1 and later, which `@nestjs/platform-fastify` v12 installs, a number passed as `trustProxy` (a hop count such as `1`) makes Fastify trust no proxy at all. `request.ip` is then the proxy's address, and the throttler counts every client behind the proxy as one."

## Fastify Server reference: trustProxy
URL: https://raw.githubusercontent.com/fastify/fastify/main/docs/Reference/Server.md. Used for: the trust values.
- (trustProxy) "`true/false`: Trust all proxies (`true`) or do not trust any proxies (`false`)." and "By enabling the `trustProxy` option, Fastify will know that it is sitting behind a proxy and that the `X-Forwarded-*` header fields may be trusted, which otherwise may be easily spoofed."

## @nest-lab/throttler-storage-redis (npm and GitHub)
URLs: https://www.npmjs.com/package/@nest-lab/throttler-storage-redis (registry JSON), https://github.com/jmcdo29/nest-lab/issues/75 and /55. Used for: peer range and health.
- (registry, peerDependencies of 1.2.0) `"@nestjs/common": "^7.0.0 || ^8.0.0 || ^9.0.0 || ^10.0.0 || ^11.0.0"`
- (npm i on Nest 12.7.3) "npm error code ERESOLVE" and "npm error peer @nestjs/common@"^7.0.0 || ^8.0.0 || ^9.0.0 || ^10.0.0 || ^11.0.0" from @nest-lab/throttler-storage-redis@1.2.0"
- (issue #75, open, 2026-09-25) title "Support NestJS 12"
- (npm, nestjs-throttler-storage-redis 0.5.1) deprecated: "Package no longer supported. Contact Support at https://www.npmjs.com/support for more info."

## RFC 6238 (TOTP), section 5.2
URL: https://www.rfc-editor.org/rfc/rfc6238.txt. Used for: the replay rule.
- "The verifier MUST NOT accept the second attempt of the OTP after the successful validation has been issued for the first OTP, which ensures one-time only use of an OTP."

## RFC 9700 (OAuth 2.0 Security BCP), section 4.14.2
URL: https://www.rfc-editor.org/rfc/rfc9700.txt. Used for: refresh token rotation and reuse detection.
- "The authorization server cannot determine which party submitted the invalid refresh token, but it will revoke the active refresh token. This stops the attack at the cost of forcing the legitimate client to obtain a fresh authorization grant."

## Better Auth 1.7.31 source (installed packages)
Paths: `node_modules/@better-auth/mcp/dist/index.mjs`, `node_modules/@better-auth/oauth-provider/dist/authorize-J-KKLn2h.mjs` and `oauth-DI2LneuZ.d.mts`, `node_modules/better-auth/dist/plugins/two-factor/`. Used for: option names and defaults.
- (mcp doc comment) "It also defaults `refreshTokenReuseInterval` to 30 seconds for all MCP clients, allowing a retried refresh to recover a rotated response. OAuth Provider remains strict by default; set the MCP option to `0` to disable the overlap window."
- (mcp source) `refreshTokenReuseInterval = 30, ...oauthOptions } = options`
- (oauth-provider types) "The amount of time in seconds that the access token is valid for. @default 3600 (1 hour) - Industry standard" for `accessTokenExpiresIn`
- (oauth-provider, registerEndpoint) `if (!opts.allowDynamicClientRegistration) throw new APIError("FORBIDDEN", { error: "access_denied", error_description: "Client registration is disabled" });`
- (two-factor) no used-code store: `verify-two-factor.mjs` holds only `failedVerificationCount` and `lockedUntil` handling; `totp/index.mjs` calls `createOTP(decrypted, { period: opts.period, digits: opts.digits }).verify(ctx.body.code)`.
