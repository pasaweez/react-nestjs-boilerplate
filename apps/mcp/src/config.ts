import { basePathSchema } from '@repo/schemas';
import { z } from 'zod';

const url = z.url({ protocol: /^https?$/ });
const origin = url.transform((value) => new URL(value).origin);

const schema = z
  .object({
    /** The public resource URL. The same value as api's: the `aud` of access tokens. */
    BASE_PATH: basePathSchema,
    MCP_URL: url,
    MCP_HOST: z.string().min(1).default('127.0.0.1'),
    MCP_PORT: z.coerce.number().int().min(0).max(65535).default(3001),
    /** api's public URL: the token issuer. */
    API_URL: origin,
    /** Where mcp reaches api (keys and JWKS), for example a service name in compose. */
    API_INTERNAL_URL: origin.optional(),
    /** Shared with api (ADR-0031). */
    INTERNAL_TOKEN: z.string().min(32),
  })
  .transform((env) => ({
    ...env,
    API_INTERNAL_URL: env.API_INTERNAL_URL ?? env.API_URL,
  }));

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
