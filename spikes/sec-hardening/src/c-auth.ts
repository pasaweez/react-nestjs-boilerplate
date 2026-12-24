// C. Better Auth hardening (ADR-0039). Every setting under test is an env toggle so one build runs all scenarios.
import { betterAuth } from "better-auth";
import { jwt, twoFactor } from "better-auth/plugins";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { mcp } from "@better-auth/mcp";
import { prismaAdapter } from "@better-auth/prisma-adapter";

export const API_URL = process.env.API_URL ?? "http://localhost:57590";
export const SPA_ORIGIN = "http://localhost:57599";
export const MCP_RESOURCE = `${API_URL}/mcp`;

/** Minimal TOTP replay guard (RFC 6238 5.2): insert a (user, code) marker in Better Auth's own `verification` table, then count markers.
 *  One marker = first use. More than one = replay or a race; both are rejected (fail closed). Markers live 90 s (3 periods). */
export const totpReplayGuard = () => ({
  id: "totp-replay-guard",
  hooks: { before: [{
    matcher: (ctx: any) => ctx.path === "/two-factor/verify-totp",
    handler: createAuthMiddleware(async (ctx) => {
      const pending = await ctx.getSignedCookie(ctx.context.createAuthCookie("two_factor").name, ctx.context.secret); // sign-in path: user comes from the pending 2FA cookie
      const userId = (await getSessionFromCtx(ctx))?.user.id ?? (pending ? (await ctx.context.internalAdapter.findVerificationValue(pending))?.value : undefined);
      if (!userId) return; // let the endpoint produce its own error
      const identifier = `totp-used:${userId}:${ctx.body.code}`;
      await ctx.context.internalAdapter.createVerificationValue({ identifier, value: "1", expiresAt: new Date(Date.now() + 90_000) });
      const n = (await ctx.context.adapter.findMany({ model: "verification", where: [{ field: "identifier", value: identifier }] })).length;
      if (n > 1) throw ctx.error("UNAUTHORIZED", { message: "TOTP code already used", code: "TOTP_CODE_ALREADY_USED" });
    }),
  }] },
});

export function createAuth(prisma: any) {
  const e = process.env;
  const dcr = e.C_DCR ?? "unauth"; // off | auth (session required) | unauth (anyone)
  return betterAuth({
    baseURL: API_URL, secret: "spike-secret-spike-secret-spike-secret-0123456789",
    database: prismaAdapter(prisma, { provider: "sqlite" }),
    trustedOrigins: [SPA_ORIGIN], disabledPaths: ["/token"],
    emailAndPassword: { enabled: true },
    session: { cookieCache: { enabled: e.C_CACHE === "1", maxAge: 300 } },
    rateLimit: { enabled: false },
    advanced: { ipAddress: { ipAddressHeaders: ["x-client-ip"] } },
    plugins: [
      jwt({ disableSettingJwtHeader: true }),
      twoFactor({ issuer: "sec-hardening", ...(e.C_TOTP_SKIP === "1" ? { skipVerificationOnEnable: true } : {}) }),
      ...(e.C_TOTP_FIX === "1" ? [totpReplayGuard()] : []),
      mcp({
        loginPage: `${SPA_ORIGIN}/sign-in`, consentPage: `${SPA_ORIGIN}/consent`, resource: MCP_RESOURCE, clientRegistrationDefaultApplicationType: "infer",
        allowDynamicClientRegistration: dcr !== "off", allowUnauthenticatedClientRegistration: dcr === "unauth",
        ...(e.C_TTL ? { accessTokenExpiresIn: Number(e.C_TTL) } : {}),
        ...(e.C_REUSE !== undefined && e.C_REUSE !== "" ? { refreshTokenReuseInterval: Number(e.C_REUSE) } : {}),
      }),
    ],
  });
}
