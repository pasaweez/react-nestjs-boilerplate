import { basePathSchema } from '@repo/schemas';
import { z } from 'zod';

/** An http(s) URL, reduced to its origin, so a trailing slash cannot break origin checks. */
const origin = z
  .url({ protocol: /^https?$/ })
  .transform((value) => new URL(value).origin);

const schema = z.object({
  DATABASE_URL: z.string().startsWith('file:'),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  /** In front of every public path. */
  BASE_PATH: basePathSchema,
  API_URL: origin,
  WEB_URL: origin,
  /** The MCP resource URL: the `aud` of MCP access tokens. */
  MCP_URL: z.url({ protocol: /^https?$/ }),
  /** Life of an MCP access token in seconds. A token stays valid after sign-out until then. */
  MCP_ACCESS_TOKEN_TTL: z.coerce.number().int().min(60).max(3600).default(900),
  AUTH_SECRET: z.string().min(32),
  EVENTS_URL: origin,
  /** Shared with events (ADR-0031). */
  INTERNAL_TOKEN: z.string().min(32),
  /**
   * The reverse proxies in front of api: IPs or CIDR ranges, with commas. Rate limits count by
   * client IP. Unset, that is the socket address, and `X-Forwarded-For` is ignored.
   */
  TRUST_PROXY: z
    .string()
    .default('')
    .transform((value) => value.split(',').flatMap((v) => v.trim() || []))
    .pipe(z.array(z.union([z.ipv4(), z.ipv6(), z.cidrv4(), z.cidrv6()]))),
  AUTH_RATE_LIMIT: z.stringbool().default(true),
  OIDC_ISSUER: z.url({ protocol: /^https?$/ }),
  OIDC_CLIENT_ID: z.string().min(1),
  OIDC_CLIENT_SECRET: z.string().min(1),
});

export type Config = z.infer<typeof schema>;

export function parseConfig(env: Record<string, string | undefined>): Config {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  // Names and rules only: a value here can be a secret.
  const issues = result.error.issues.map(
    (issue) => `${issue.path.join('.')}: ${issue.message}`,
  );
  throw new Error(`Invalid config\n${issues.join('\n')}`);
}

export const loadConfig = () => parseConfig(process.env);
