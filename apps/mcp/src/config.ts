import { basePathSchema, originSchema } from '@repo/schemas';
import { z } from 'zod';

const schema = z
  .object({
    BASE_PATH: basePathSchema,
    /** The public origin of mcp. The same value as api's. */
    MCP_URL: originSchema,
    MCP_HOST: z.string().min(1).default('127.0.0.1'),
    MCP_PORT: z.coerce.number().int().min(0).max(65535).default(3001),
    /** api's public URL: the token issuer. */
    API_URL: originSchema,
    /** Where mcp reaches api (keys and JWKS), for example a service name in compose. */
    API_INTERNAL_URL: originSchema.optional(),
    /** Shared with api (ADR-0031). */
    INTERNAL_TOKEN: z.string().min(32),
  })
  .transform((env) => ({
    ...env,
    /** The `aud` of access tokens. */
    MCP_RESOURCE: `${env.MCP_URL}/mcp`,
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
