// apps/api/src/auth/{auth,totp-replay-guard,auth.controller,auth.module}.ts
import type { Db } from '../common/sqlite';

export interface AuthConfig {
  baseURL: string;
  secret: string;
  trustedOrigins: string[];
  mcpResource: string; // http://.../mcp
  oidc: { discoveryUrl: string; clientId: string; clientSecret: string };
}

/**
 * betterAuth({
 *   database: prismaAdapter(db, { provider: 'sqlite' }),          // transaction: false (default)
 *   emailAndPassword: { enabled, password: { hash, verify } }     // argon2id m=19456 t=2 p=1
 *   session: { cookieCache: { enabled: false } },
 *   advanced: { ipAddress: header set by our forwarder from Fastify's trusted client IP },
 *   plugins: [ twoFactor(), totpReplayGuard(),                    // hook from sec-hardening.md 4.5
 *              passkey(), genericOAuth({ config: [mock oidc] }),
 *              jwt(), bearer(),                                   // inferred needed by mcp() / socket bearer
 *              mcp({ resource, refreshTokenReuseInterval: 0, accessTokenExpiresIn,
 *                    allowDynamicClientRegistration: false }),
 *              apiKey({ rateLimit: { enabled: true, timeWindow: 60_000, maxRequests: 600 } }) ],
 * })
 * No databaseHooks for user.created: the SQL trigger does it.
 */
export function createAuth(db: Db, config: AuthConfig) {
  throw new Error('not implemented');
}

/**
 * AuthController: @Public() @All('api/auth/*') and '.well-known/*': builds a Fetch Request from
 * req.rawBody; methods outside GET/POST/PUT/PATCH/DELETE/OPTIONS/HEAD -> 405.
 * InternalModule: POST /internal/api-keys/verify {key} -> {valid:true,userId} | {valid:false}
 */
