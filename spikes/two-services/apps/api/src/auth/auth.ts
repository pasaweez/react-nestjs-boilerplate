import { betterAuth } from "better-auth";
import { bearer, jwt } from "better-auth/plugins";
import { mcp } from "@better-auth/mcp";
import { apiKey } from "@better-auth/api-key";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { config } from "../config.js";
export function createAuth(prisma: any) {
  return betterAuth({
    appName: "rnb-two-services", baseURL: config.baseUrl, secret: config.secret,
    database: prismaAdapter(prisma, { provider: "sqlite" }),
    trustedOrigins: ["http://localhost:57620"],
    disabledPaths: ["/token"], // docs: with mcp() the session-JWT route must be off
    emailAndPassword: { enabled: true },
    rateLimit: { enabled: false },
    plugins: [
      bearer(), jwt({ disableSettingJwtHeader: true }),
      mcp({ loginPage: "http://localhost:57620/sign-in", consentPage: "http://localhost:57620/consent", resource: config.mcpResource, allowDynamicClientRegistration: true, allowUnauthenticatedClientRegistration: true, clientRegistrationDefaultApplicationType: "infer" }),
      apiKey({ defaultPrefix: "zs_", rateLimit: { enabled: process.env.KEY_RATE_LIMIT === "1" } }),
    ],
  });
}
