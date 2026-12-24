/**
 * Better Auth instance (K1, K4). Pure factory: config + db client in, auth out. Imports and option
 * placement copied from spikes/sec-hardening/src/c-auth.ts (1.7.31, where each option changed the
 * observed result, sec-hardening.md 4.1-4.5). `mcp` comes from `@better-auth/mcp`; its oauth options are top level.
 *
 * Uses `db.client` (the guarded outer client) with `transaction: false`: user.created comes from the
 * SQLite trigger (P1), so no Better Auth tx is needed. Better Auth on top of the lock wrapper is
 * UNTESTED (P2 "Not tested").
 */
import { prismaAdapter } from '@better-auth/prisma-adapter';
import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { mcp } from '@better-auth/mcp';
import { apiKey, genericOAuth, jwt, twoFactor } from 'better-auth/plugins';
import type { Config } from '../config.js';
import type { DbClient } from '../db/db.js';
import { argon2idHash, argon2idVerify } from './password.js';
import { totpReplayGuard } from './totp-replay-guard.js';

export const API_KEY_PREFIX = 'rnb_';
/** Set by AuthController from Fastify's `req.ip` (trustProxy applied), overwriting any client value. */
export const CLIENT_IP_HEADER = 'x-client-ip';

export function createAuth(config: Config, client: DbClient) {
  return betterAuth({
    baseURL: config.API_PUBLIC_URL,
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [config.WEB_ORIGIN],
    disabledPaths: ['/token'], // mcp() on: no session JWT minting for other services (ADR-0031)
    // TODO: prismaAdapter types want a PrismaClient; DbClient lacks $transaction. Check the adapter never
    // calls $transaction with transaction: false (source read in P1: it does not), then narrow the cast.
    database: prismaAdapter(client as never, { provider: 'sqlite', transaction: false }),
    emailAndPassword: {
      enabled: true,
      // argon2id m=19456, t=2, p=1 (K1 "Password stored as argon2id")
      password: { hash: argon2idHash, verify: argon2idVerify },
    },
    session: { cookieCache: { enabled: false } }, // ADR-0039: revoked session 401 at once
    advanced: {
      // better-auth.md 3.2: pass the trusted client IP, else every client shares one limiter bucket.
      // Never `x-forwarded-for` here: a client could set it and pick its own bucket.
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    },
    plugins: [
      twoFactor({ issuer: 'react-nestjs-boilerplate' }),
      totpReplayGuard(), // sec-hardening 4.5: 40/40 replays rejected
      // rpID is the registrable domain the WEB origin belongs to (app.example.com -> example.com), not api's host.
      passkey({ rpID: config.PASSKEY_RP_ID, rpName: 'react-nestjs-boilerplate', origin: config.WEB_ORIGIN }),
      genericOAuth({
        config: [
          {
            providerId: 'mock-oidc',
            clientId: config.OIDC_CLIENT_ID,
            clientSecret: config.OIDC_CLIENT_SECRET,
            // explicit URLs, no discovery: the browser and the api container reach the mock at different hosts
            authorizationUrl: config.OIDC_AUTHORIZATION_URL,
            tokenUrl: config.OIDC_TOKEN_URL,
            userInfoUrl: config.OIDC_USERINFO_URL,
            scopes: ['openid', 'email', 'profile'],
            pkce: true,
          },
        ],
      }),
      jwt({ disableSettingJwtHeader: true }), // JWKS for mcp
      mcp({
        loginPage: `${config.WEB_ORIGIN}/sign-in`,
        consentPage: `${config.WEB_ORIGIN}/consent`,
        resource: config.MCP_RESOURCE_URL,
        accessTokenExpiresIn: config.MCP_ACCESS_TOKEN_TTL_S, // sec-hardening 4.3
        refreshTokenReuseInterval: 0, // sec-hardening 4.2 (mcp default is 30)
        allowDynamicClientRegistration: false, // sec-hardening 4.4, K4 "DCR is off"
      }),
      apiKey({
        prefix: API_KEY_PREFIX,
        // two-services 2.4: default 10 per window broke mcp's verify loop. Raised, not disabled.
        rateLimit: { enabled: true, timeWindow: 60_000, maxRequests: config.API_KEY_VERIFY_PER_MINUTE },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export const AUTH = Symbol('Auth');
