/** Request checks for /mcp (K4): Host and Origin, then a JWT or an API key. Cookies are never read. */
import type { IncomingHttpHeaders } from 'node:http';
import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  type JWTVerifyGetKey,
} from 'jose';
import type { Config } from './config.ts';

/**
 * DNS rebinding defence. MCP: "Servers MUST validate the Origin header". Exact match, port included.
 * A client that is not a browser sends no Origin.
 */
export function allowedOriginHost(
  headers: IncomingHttpHeaders,
  mcpUrl: string,
) {
  const allowed = new URL(mcpUrl);
  return (
    headers.host?.toLowerCase() === allowed.host &&
    (headers.origin === undefined || headers.origin === allowed.origin)
  );
}

const metadataPath = '/.well-known/oauth-protected-resource';

/** The paths RFC 9728 clients try: with the resource path, and without. */
export const metadataPaths = (mcpUrl: string) => [
  metadataPath + new URL(mcpUrl).pathname.replace(/\/$/, ''),
  metadataPath,
];

export const protectedResourceMetadata = (config: Config) => ({
  resource: config.MCP_URL,
  authorization_servers: [`${config.API_URL}/api/auth`],
  bearer_methods_supported: ['header'],
});

export const wwwAuthenticate = (mcpUrl: string, invalidToken: boolean) =>
  `Bearer ${invalidToken ? 'error="invalid_token", ' : ''}resource_metadata="${new URL(metadataPaths(mcpUrl)[0], mcpUrl).href}"`;

export interface Caller {
  readonly userId: string;
}

/** `status` 401: bad credential. 429: key rate limit. 503: we could not check it. */
export class AuthError extends Error {
  readonly status: 401 | 429 | 503;
  constructor(status: 401 | 429 | 503, options?: ErrorOptions) {
    super(`auth failed with ${status}`, options);
    this.status = status;
  }
}

/** jose errors that mean the token is bad. Anything else (JWKS fetch) is our fault. */
const BAD_TOKEN = [
  errors.JWTExpired,
  errors.JWTClaimValidationFailed,
  errors.JWTInvalid,
  errors.JWSInvalid,
  errors.JWSSignatureVerificationFailed,
  errors.JWKSNoMatchingKey,
  errors.JOSEAlgNotAllowed,
  errors.JOSENotSupported,
];

export function createAuthenticator(
  config: Config,
  jwks: JWTVerifyGetKey = createRemoteJWKSet(
    new URL('/api/auth/jwks', config.API_INTERNAL_URL),
  ),
) {
  async function fromJwt(token: string): Promise<Caller> {
    try {
      const { payload } = await jwtVerify(token, jwks, {
        issuer: `${config.API_URL}/api/auth`,
        audience: config.MCP_URL,
        requiredClaims: ['sub', 'exp'],
      });
      return { userId: payload.sub as string };
    } catch (error) {
      const bad = BAD_TOKEN.some((type) => error instanceof type);
      throw new AuthError(bad ? 401 : 503, { cause: error });
    }
  }

  async function fromApiKey(key: string): Promise<Caller> {
    let response: Response;
    let body: { userId?: unknown };
    try {
      response = await fetch(
        `${config.API_INTERNAL_URL}/internal/api-keys/verify`,
        {
          method: 'POST',
          headers: {
            'x-internal-token': config.INTERNAL_TOKEN,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ key }),
          redirect: 'error', // the token must not follow a redirect
          signal: AbortSignal.timeout(5_000),
        },
      );
      if (response.status === 429) throw new AuthError(429);
      if (!response.ok) throw new Error(`api answered ${response.status}`);
      body = (await response.json()) as { userId?: unknown };
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError(503, { cause: error });
    }
    if (typeof body.userId !== 'string') throw new AuthError(401);
    return { userId: body.userId };
  }

  /** `undefined`: no bearer credential at all. */
  return async (authorization: string | undefined) => {
    const token = /^Bearer +(\S+)$/i.exec(authorization ?? '')?.[1];
    if (!token) return undefined;
    // Three parts is a JWT; a key has no dots. A failed JWT is never tried as a key.
    if (token.split('.').length === 3)
      return { token, ...(await fromJwt(token)) };
    if (token.length > 512) throw new AuthError(401);
    return { token, ...(await fromApiKey(token)) };
  };
}
