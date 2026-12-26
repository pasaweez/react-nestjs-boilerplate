import { apiKey } from '@better-auth/api-key';
import { mcp } from '@better-auth/mcp';
import { passkey } from '@better-auth/passkey';
import { prismaAdapter } from '@better-auth/prisma-adapter';
import { betterAuth } from 'better-auth';
import { genericOAuth, jwt, twoFactor } from 'better-auth/plugins';
import type { Config } from '../config.ts';
import type { Db } from '../db/db.ts';
import { hashPassword, verifyPassword } from './password.ts';
import { totpReplayGuard } from './totp-replay.ts';

export const AUTH = Symbol('AUTH');
/** The only header Better Auth reads the client IP from. AuthController always overwrites it. */
export const CLIENT_IP_HEADER = 'x-client-ip';
const APP_NAME = 'app';

export function createAuth(
  config: Config,
  db: Db,
  // Only the seed script passes `true`. Never make this an env var.
  { allowClientAdmin = false } = {},
) {
  return betterAuth({
    appName: APP_NAME,
    // An origin only: with a path here, `basePath` is ignored with no error.
    baseURL: config.API_URL,
    basePath: config.AUTH_PATH,
    secret: config.AUTH_SECRET,
    // `db.client.$transaction` is undefined, so Better Auth takes its non-transaction path.
    database: prismaAdapter(db.client, {
      provider: 'sqlite',
      transaction: false,
    }),
    trustedOrigins: [config.WEB_URL],
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    // Off: a cached cookie kept a signed-out session alive (ADR-0039).
    session: { cookieCache: { enabled: false } },
    rateLimit: { enabled: config.AUTH_RATE_LIMIT },
    advanced: {
      cookiePrefix: config.COOKIE_PREFIX,
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    },
    // Required with mcp(): session JWTs share the signing key with access tokens.
    disabledPaths: ['/token'],
    plugins: [
      jwt({ disableSettingJwtHeader: true }),
      twoFactor({ issuer: APP_NAME }),
      totpReplayGuard(),
      passkey({
        rpID: new URL(config.WEB_URL).hostname,
        rpName: APP_NAME,
        origin: config.WEB_URL,
        // Passkey sign-in skips TOTP, so the passkey itself must be two factors (NIST SP 800-63B-4).
        authenticatorSelection: { userVerification: 'required' },
      }),
      genericOAuth({
        config: [
          {
            providerId: 'oidc',
            discoveryUrl: `${config.OIDC_ISSUER.replace(/\/$/, '')}/.well-known/openid-configuration`,
            clientId: config.OIDC_CLIENT_ID,
            clientSecret: config.OIDC_CLIENT_SECRET,
            scopes: ['openid', 'email', 'profile'],
            pkce: true,
          },
        ],
      }),
      mcp({
        loginPage: `${config.WEB_APP_URL}/sign-in`,
        consentPage: `${config.WEB_APP_URL}/consent`,
        resource: config.MCP_RESOURCE,
        allowDynamicClientRegistration: false,
        refreshTokenReuseInterval: 0,
        accessTokenExpiresIn: config.MCP_ACCESS_TOKEN_TTL,
        // DCR off does not stop a signed-in user from creating a client.
        // Only a seed script with its own instance may allow it.
        clientPrivileges: () => allowClientAdmin,
      }),
      // The default is 10 requests per day per key.
      apiKey({
        rateLimit: { enabled: true, timeWindow: 60_000, maxRequests: 600 },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
