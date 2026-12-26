import { z } from 'zod';

/** Empty, or like `/shop` or `/a/b`. */
export const basePathSchema = z
  .string()
  .regex(
    /^(\/[a-z0-9-]+)*$/,
    'must be empty, or a path such as /shop with no slash at the end',
  )
  .default('');
