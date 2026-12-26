import { z } from 'zod';

/** Empty, or like `/shop` or `/a/b`. */
export const basePathSchema = z
  .string()
  .regex(
    /^(\/[a-z0-9-]+)*$/,
    'must be empty, or a path such as /shop with no slash at the end',
  )
  .default('');

/** An http(s) origin. A path, query, hash or user is an error, never cut. `http://x/` gives `http://x`. */
export const originSchema = z
  .url({ protocol: /^https?$/ })
  .refine((value) => {
    const url = URL.parse(value);
    return url?.href === `${url?.origin}/`;
  }, 'must be an origin with no path, such as https://example.com')
  .transform((value) => new URL(value).origin);
