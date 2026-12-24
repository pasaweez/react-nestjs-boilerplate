# Sources: better-auth (fetched 2026-12-20)

Docs were read as raw MDX from `https://raw.githubusercontent.com/better-auth/better-auth/main/docs/content/docs/<path>.mdx` (public pages are at `https://www.better-auth.com/docs/<path>`). Quotes are exact text from those files.

## 1. NestJS integration (Better Auth docs)
- URL: https://raw.githubusercontent.com/better-auth/better-auth/main/docs/content/docs/integrations/nestjs.mdx
- Quotes (Basic Setup): "Currently the library has beta support for Fastify, if you experience any issues with it, please open an issue at [nestjs-better-auth](https://github.com/ThallesP/nestjs-better-auth)." / "Disable NestJS's built-in body parser to allow Better Auth to handle the raw request body" / "**Global by default**: An `AuthGuard` is registered globally by this module. All routes are protected unless you explicitly allow access."
- Used for: Fastify beta status, bodyParser false, global guard, `@AllowAnonymous`.

## 2. @thallesp/nestjs-better-auth README (npm package 2.8.1, `node_modules/.../README.md`)
- Quotes (Basic Setup): "If you configure `trustedOrigins`, this module also applies Better Auth CORS headers for auth routes. On Fastify, Better Auth routes are mounted through middleware, so app-level `@fastify/cors` does not fully cover them by itself." / "WebSocket is also supported ... you must set the AuthGuard for all of them, either at the Gateway or Message level"
- Source code read: `dist/index.mjs`, `AuthGuard.canActivate` (calls `auth.api.getSession` before `isPublic`), `AuthModule.configure` (fastify branch uses `handleFastifyTrustedOriginsCors`, otherwise `enableCors`).
- Used for: guard order, CORS behaviour per adapter, middleware option.

## 3. Email and password, password hashing
- URL: .../authentication/email-password.mdx
- Quotes: "**Password Hashing**: Better Auth uses `scrypt` to hash passwords." / "You can pass custom password hashing algorithm by setting `password` option in the `emailAndPassword` configuration." (example uses `@node-rs/argon2` with `algorithm: 2, // Argon2id`, `emailAndPassword.password.hash/verify`)
- Used for: default algorithm and the custom hash option.

## 4. Rate limit
- URL: .../concepts/rate-limit.mdx
- Quotes: "Window: 10 seconds * Max Requests: 100 requests" / "`/sign-in/email`: Is limited to 3 requests within 10 seconds." / "Rate limiting is disabled in development mode by default." / "When no address is found ... These requests share one counter for each path"
- Used for: brute-force defaults and the shared-bucket gotcha.

## 5. Cookies
- URL: .../concepts/cookies.mdx
- Quotes: "All cookies are `httpOnly` and `secure` when the server is running in production mode." / "By default, cookies are secure only when the server is running in production mode. You can force cookies to be always secure by setting `useSecureCookies` to `true`"
- Used for: cookie flags.

## 6. JWT plugin
- URL: .../plugins/jwt.mdx (and quotes already in `sources/security.md`)
- Used for: `/token`, JWKS endpoint; EdDSA default observed by running it.

## 7. 2FA, Passkey, Generic OAuth, Users and accounts
- URLs: .../plugins/2fa.mdx, .../plugins/passkey.mdx, .../plugins/generic-oauth.mdx, .../concepts/users-accounts.mdx
- Quotes: 2fa: "By default, `twoFactorEnabled` remains `false` until the user verifies a TOTP code." generic-oauth: "Providers are registered as first-class social providers and use the standard `signIn.social` flow, with PKCE and issuer validation enabled by default." / "Better Auth skips a provider when discovery returns invalid verification metadata, or when discovery leaves no usable authorization endpoint or token exchange". users-accounts: "Account linking is [enabled by default] and lets users associate multiple authentication methods with a single account. With Better Auth, users can connect additional social sign-ons or OAuth providers to their existing accounts if the provider confirms the user's email as verified."
- Used for: plugin behaviour and the linking rule (observed: local email must also be verified).

## 8. Google and GitHub provider pages
- URLs: .../authentication/google.mdx, .../authentication/github.mdx
- Quotes: "You must configure the `baseURL` to avoid `redirect_uri_mismatch` errors." / "Important: You MUST include the user:email scope in your GitHub app." / "set the redirect URL to `http://localhost:3000/api/auth/callback/github` for local development"
- Used for: config the built-in providers would need (not run).

## 9. Prisma and Mongo adapters
- URLs: .../adapters/prisma.mdx, .../adapters/mongo.mdx; npm registry `@better-auth/prisma-adapter@1.7.31` peerDependencies `prisma ^5.0.0 || ^6.0.0 || ^7.0.0`
- Quote (Prisma page): "Prisma ORM 8 has a different client API and is not supported by the adapter yet (tracked in [#9636](https://github.com/better-auth/better-auth/issues/9636))."
- Used for: choosing the Prisma adapter for Prisma 6 Mongo.

## 10. MCP plugin
- URL: .../plugins/mcp.mdx
- Quotes: "`mcp()` is the OAuth provider. Do not also register a separate `oauthProvider()` plugin in the same app." / "MCP deprecates Dynamic Client Registration (DCR), so Better Auth never enables DCR implicitly." / "Disable the JWT plugin's `/token` route and its `set-auth-jwt` header. Session JWTs share the access tokens' signing key" / "Unauthenticated requests receive a JSON-RPC `401` with the RFC 9728 `WWW-Authenticate` header" / "`requireMcpAuth` rejects opaque access tokens, which have no `aud` claim." / "Inside the window, reuse of a rotated refresh token is not treated as replay" (30 s default) / "Install `@better-auth/mcp`, the recommended `@better-auth/cimd` companion package, and version 2 of the official MCP TypeScript SDK."
- Used for: provider choice, config, resource binding, refresh window.

## 11. API key plugin
- URLs: .../plugins/api-key/index.mdx, `/reference.mdx`, `/advanced.mdx`
- Quotes: "### Verify an API key" (`/api-key/verify` method marked server-only) / "This is generally not recommended, as it can lead to security issues if not used carefully. A leaked api key can be used to impersonate a user." (sessions from API keys)
- Used for: key creation, verify, session-from-key option (not used).

## 12. MCP authorization specification, 2026-07-28
- URL: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization (fetched through a summarising fetch tool)
- Quotes: "MCP servers **MUST** implement OAuth 2.0 Protected Resource Metadata ([RFC9728])." / "MCP clients **MUST** send this parameter regardless of whether authorization servers support it." (resource parameter) / "MCP servers **MUST** validate that access tokens were issued specifically for them as the intended audience" / "Invalid or expired tokens **MUST** receive an HTTP 401 response." / "[Dynamic Client Registration] is deprecated and retained for backwards compatibility with authorization servers that do not support Client ID Metadata Documents." / "MCP servers **SHOULD** include a `scope` parameter in the `WWW-Authenticate` header"
- Used for: spec checklist in section 3.9.

## 13. MCP TypeScript SDK v2 client OAuth guide
- URL: https://ts.sdk.modelcontextprotocol.io/v2/clients/oauth.html (and `/clients/connect`)
- Quotes: "Reconnect on a FRESH transport — a started transport cannot be restarted." / "The SDK does not validate `state` — compare it to the value your provider generated."
- Package facts read from `@modelcontextprotocol/client@2.6.0`: `ClientOptions.versionNegotiation.mode` accepts `'legacy' | 'auto' | { pin: string }`.
- Used for: client flow and the version pin.

## 14. Repo health (gh api, 2026-12-20)
- `gh api repos/better-auth/better-auth`, `gh api repos/ThallesP/nestjs-better-auth`, releases, commits since 2025-12-20, issue search. Numbers are in the report, section 4.

## 15. Prior art in this repo
- `docs/research/security.md` (jose validator, argon2id timings, better-auth docs-only notes), `docs/research/websocket.md` (handshake checks), `spikes/prisma8/` (Prisma 6 runtime copy trick).
