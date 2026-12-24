import { z } from 'zod';

export const healthSchema = z.object({ status: z.literal('ok') });
export type Health = z.infer<typeof healthSchema>;

export const meSchema = z.object({ id: z.string(), email: z.email() });
export type Me = z.infer<typeof meSchema>;

/** The NestJS default error body. */
export const errorSchema = z.object({
  statusCode: z.int(),
  message: z.union([z.string(), z.array(z.string())]),
  error: z.string().optional(),
});
