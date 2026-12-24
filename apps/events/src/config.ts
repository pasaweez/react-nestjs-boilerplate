import { z } from 'zod';

// Own names for URL, host and port: api and events read the same .env file.
const schema = z.object({
  EVENTS_DATABASE_URL: z.string().regex(/^mongodb(\+srv)?:\/\//),
  EVENTS_HOST: z.string().min(1).default('127.0.0.1'),
  EVENTS_PORT: z.coerce.number().int().min(0).max(65535).default(3002),
  /** Shared with api (ADR-0031). */
  INTERNAL_TOKEN: z.string().min(32),
});

const workerSchema = schema.extend({
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  // Delivery rows also stop a repeated fan-out job from sending twice. Its retries span about
  // 6 days (20 attempts), so the minimum is 7.
  DELIVERY_RETENTION_DAYS: z.coerce.number().int().min(7).default(30),
  /** Touched while the worker is healthy; a container health check reads its age. */
  WORKER_HEARTBEAT_FILE: z.string().min(1).optional(),
});

export type Config = z.infer<typeof schema>;
export type WorkerConfig = z.infer<typeof workerSchema>;

function parse<S extends z.ZodType>(
  shape: S,
  env: Record<string, string | undefined>,
): z.output<S> {
  const result = shape.safeParse(env);
  if (result.success) return result.data;
  // Names and rules only: a value here can be a secret.
  const issues = result.error.issues.map(
    (issue) => `${issue.path.join('.')}: ${issue.message}`,
  );
  throw new Error(`Invalid config\n${issues.join('\n')}`);
}

export const parseConfig = (env: Record<string, string | undefined>) =>
  parse(schema, env);
export const parseWorkerConfig = (env: Record<string, string | undefined>) =>
  parse(workerSchema, env);

export const loadConfig = () => parseConfig(process.env);
export const loadWorkerConfig = () => parseWorkerConfig(process.env);
