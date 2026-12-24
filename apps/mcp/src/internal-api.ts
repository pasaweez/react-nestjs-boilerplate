import type { Config } from './config.ts';

/**
 * Calls api's `/internal/*` routes. Put input in the body, never in the path: the caller controls
 * it, and the request carries the internal token.
 */
export type InternalApi = (
  path: `/internal/${string}`,
  body: object,
) => Promise<Response>;

export const createInternalApi =
  (config: Config): InternalApi =>
  (path, body) =>
    fetch(`${config.API_INTERNAL_URL}${path}`, {
      method: 'POST',
      headers: {
        'x-internal-token': config.INTERNAL_TOKEN,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      redirect: 'error', // the token must not follow a redirect
      signal: AbortSignal.timeout(5_000),
    });
