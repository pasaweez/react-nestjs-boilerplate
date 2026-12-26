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
  async (path, body) => {
    const start = performance.now();
    let response: Response | undefined;
    try {
      response = await fetch(`${config.API_INTERNAL_URL}${path}`, {
        method: 'POST',
        headers: {
          'x-internal-token': config.INTERNAL_TOKEN,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
        redirect: 'error', // the token must not follow a redirect
        signal: AbortSignal.timeout(5_000),
      });
      return response;
    } finally {
      // The id of api, to find the same request in its log.
      console.log(
        JSON.stringify({
          time: new Date().toISOString(),
          msg: 'api call',
          requestId: response?.headers.get('x-request-id') ?? null,
          path,
          status: response?.status ?? null,
          ms: Math.round(performance.now() - start),
        }),
      );
    }
  };
