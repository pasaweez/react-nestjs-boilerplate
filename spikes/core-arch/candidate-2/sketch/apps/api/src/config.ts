/**
 * The only api file that reads process.env. `parseConfig` is pure (env object in, typed config out).
 * `readEnv(shape)` lets an example module read its own variables without core knowing them,
 * and without an import cycle (config.ts never imports examples.ts).
 */
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().default(3000),
  /** Public origin of api; Better Auth baseURL and the issuer mcp checks. */
  API_PUBLIC_URL: z.url(),
  WEB_ORIGIN: z.url(),
  DATABASE_URL: z.string().startsWith('file:'),
  REDIS_URL: z.url(),
  /** events base URL on the internal network. */
  EVENTS_INTERNAL_URL: z.url(),
  INTERNAL_TOKEN: z.string().min(32),
  BETTER_AUTH_SECRET: z.string().min(32),
  /** Public URL of the MCP resource, e.g. http://localhost:3002/mcp. Token `aud`. */
  MCP_RESOURCE_URL: z.url(),
  MCP_ACCESS_TOKEN_TTL_S: z.coerce.number().int().positive().default(900),
  OIDC_CLIENT_ID: z.string(),
  OIDC_CLIENT_SECRET: z.string(),
  /** Browser-facing authorize URL and server-facing token/userinfo URLs differ in compose. */
  OIDC_AUTHORIZATION_URL: z.url(),
  OIDC_TOKEN_URL: z.url(),
  OIDC_USERINFO_URL: z.url(),
  /** Fastify trustProxy: proxy address or CIDR. Never `true` (sec-hardening 3.3). */
  TRUST_PROXY: z.string().default('loopback'),
  /** Registrable domain of WEB_ORIGIN (localhost in compose). */
  PASSKEY_RP_ID: z.string().min(1),
  API_KEY_VERIFY_PER_MINUTE: z.coerce.number().int().default(600),
});

export type Config = z.output<typeof schema> & { readonly mode: 'serve' | 'spec' };

export function parseConfig(env: Record<string, string | undefined>, mode: Config['mode'] = 'serve'): Config {
  return { ...schema.parse(env), mode };
}

/** Placeholder env for spec generation: valid shapes, no reachable services. DATABASE_URL is in-memory. */
export const SPEC_ENV: Record<string, string> = {
  API_PUBLIC_URL: 'http://localhost:3000',
  WEB_ORIGIN: 'http://localhost:5173',
  DATABASE_URL: 'file::memory:',
  REDIS_URL: 'redis://spec.invalid:6379',
  EVENTS_INTERNAL_URL: 'http://spec.invalid',
  INTERNAL_TOKEN: 'x'.repeat(32),
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  MCP_RESOURCE_URL: 'http://localhost:3002/mcp',
  PASSKEY_RP_ID: 'localhost',
  OIDC_CLIENT_ID: 'spec',
  OIDC_CLIENT_SECRET: 'spec',
  OIDC_AUTHORIZATION_URL: 'http://spec.invalid/authorize',
  OIDC_TOKEN_URL: 'http://spec.invalid/token',
  OIDC_USERINFO_URL: 'http://spec.invalid/userinfo',
};

export const loadConfig = (mode: Config['mode'] = 'serve') => parseConfig(mode === 'spec' ? SPEC_ENV : process.env, mode);

/** For example modules: `const { HOLIDAY_COUNTRY } = readEnv(z.object({ HOLIDAY_COUNTRY: z.string().default('DE') }))`. */
export const readEnv = <S extends z.ZodType>(shape: S): z.output<S> => shape.parse(process.env);
