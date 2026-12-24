/**
 * mcp request auth (K4). Plain functions over a Fetch-style request; no framework.
 * Order per request: origin/host check -> bearer parse -> API key or JWT -> Caller.
 */
import type { JWTVerifyGetKey } from 'jose';
import type { Caller } from './tools.js';

export interface McpAuthConfig {
  /** Public resource URL, e.g. http://localhost:3002/mcp. JWT `aud` must contain it. */
  readonly resourceUrl: string;
  /** Public api issuer (Better Auth baseURL + /api/auth). JWT `iss`. */
  readonly issuer: string;
  /** api JWKS on the INTERNAL network (compose: http://api:3000/api/auth/jwks). Issuer stays public. */
  readonly jwksUrl: string;
  readonly apiKeyPrefix: string;
  /** DNS rebinding defence: allowed Host values and allowed Origin values (absent Origin is allowed for non-browser clients). */
  readonly allowedHosts: ReadonlySet<string>;
  readonly allowedOrigins: ReadonlySet<string>;
}

export type AuthResult =
  | { ok: true; caller: Caller }
  | { ok: false; status: 401; wwwAuthenticate: string }
  | { ok: false; status: 403; reason: 'bad_origin' | 'bad_host' };

/** Pure. MCP spec: "Servers MUST validate the Origin header". The TS SDK does not (DESIGN.md 11). */
export function checkOriginHost(headers: Headers, cfg: McpAuthConfig): AuthResult | null {
  const host = headers.get('host');
  if (!host || !cfg.allowedHosts.has(host)) return { ok: false, status: 403, reason: 'bad_host' };
  const origin = headers.get('origin');
  if (origin !== null && !cfg.allowedOrigins.has(origin)) return { ok: false, status: 403, reason: 'bad_origin' };
  return null;
}

/** RFC 9728: points clients at mcp's own Protected Resource Metadata (two-services 2.4). */
export const wwwAuthenticate = (cfg: McpAuthConfig) =>
  `Bearer resource_metadata="${new URL('/.well-known/oauth-protected-resource/mcp', cfg.resourceUrl)}"`;

/**
 * authenticate(headers):
 *   bearer = Authorization 'Bearer x' or 'x-api-key'; none -> 401 + wwwAuthenticate
 *   startsWith(apiKeyPrefix) -> POST api /internal/api-keys/verify -> { userId } or 401   (via: 'api_key')
 *   else jwtVerify(token, jwks, { issuer, audience: resourceUrl }) -> sub or 401          (via: 'oauth')
 *   Session cookies are ignored (K4: "a session cookie only" -> 401).
 * jwks = createRemoteJWKSet(new URL(cfg.jwksUrl)) is created once and caches keys (verify p50 0.20 ms).
 */
export function createAuthenticator(_cfg: McpAuthConfig, _jwks: JWTVerifyGetKey, _verifyApiKey: (key: string) => Promise<string | null>) {
  return async (_headers: Headers): Promise<AuthResult> => {
    throw new Error('not implemented');
  };
}

/** PRM body for GET /.well-known/oauth-protected-resource/mcp. */
export const protectedResourceMetadata = (cfg: McpAuthConfig) => ({
  resource: cfg.resourceUrl,
  authorization_servers: [cfg.issuer],
  bearer_methods_supported: ['header'],
});
