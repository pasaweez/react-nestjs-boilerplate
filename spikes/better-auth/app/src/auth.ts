// Better Auth instance. Core = email/password + sessions + bearer + jwt. Optional plugin blocks are marked PLUGIN.
import { betterAuth } from "better-auth";
import { bearer, jwt, twoFactor, genericOAuth } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { mcp } from "@better-auth/mcp";
import { apiKey } from "@better-auth/api-key";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { hashPassword, verifyPassword } from "./password.js";

export const SPA_ORIGIN = process.env.SPA_ORIGIN ?? "http://localhost:57020";
export const API_URL = process.env.API_URL ?? "http://localhost:57002";
export const OIDC_ISSUER = process.env.OIDC_ISSUER ?? "http://localhost:57030/default";

export const MCP_RESOURCE = process.env.MCP_RESOURCE ?? "http://localhost:57002/mcp";
const MCP_ON = process.env.BA_MCP === "1";

export function createAuth(prisma: any, provider: "sqlite" | "mongodb") {
  return betterAuth({
    appName: "ba-spike",
    baseURL: API_URL,
    secret: process.env.BA_SECRET ?? "spike-secret-spike-secret-spike-secret-0123456789",
    database: prismaAdapter(prisma, { provider }),
    trustedOrigins: [SPA_ORIGIN],
    ...(MCP_ON ? { disabledPaths: ["/token"] } : {}), // docs: with mcp(), the session-JWT /token route must be off
    emailAndPassword: { enabled: true, password: { hash: hashPassword, verify: verifyPassword } },
    session: { cookieCache: { enabled: process.env.BA_COOKIE_CACHE === "1", maxAge: 300 } },
    rateLimit: { enabled: process.env.BA_RATE_LIMIT !== "0" }, // default off in dev
    advanced: {
      useSecureCookies: process.env.BA_SECURE_COOKIES === "1",
      ipAddress: { ipAddressHeaders: ["x-client-ip"] }, // direct connection: our code sets it (docs "Clients connect directly")
      defaultCookieAttributes: process.env.BA_SAMESITE ? { sameSite: process.env.BA_SAMESITE as any } : undefined,
    },
    plugins: [
      bearer(), // PLUGIN bearer
      jwt(MCP_ON ? { disableSettingJwtHeader: true } : {}), // PLUGIN jwt (JWKS at /api/auth/jwks)
      twoFactor({ issuer: "ba-spike" }), // PLUGIN twoFactor
      passkey({ rpID: "localhost", rpName: "ba-spike", origin: SPA_ORIGIN }), // PLUGIN passkey
      genericOAuth({ config: [{ providerId: "mock", discoveryUrl: `${OIDC_ISSUER}/.well-known/openid-configuration`, clientId: "ba-client", clientSecret: "ba-secret", scopes: ["openid", "email", "profile"], pkce: true }] }), // PLUGIN genericOAuth
      ...(MCP_ON ? [
        mcp({ loginPage: `${SPA_ORIGIN}/sign-in`, consentPage: `${SPA_ORIGIN}/consent`, resource: MCP_RESOURCE, allowDynamicClientRegistration: true, allowUnauthenticatedClientRegistration: true, clientRegistrationDefaultApplicationType: "infer" }), // PLUGIN mcp (OAuth provider)
        apiKey({ defaultPrefix: "zs_" }), // PLUGIN api-key
      ] : []),
    ],
  });
}
