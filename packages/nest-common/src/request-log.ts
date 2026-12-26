import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

export const REQUEST_ID_HEADER = 'x-request-id';

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/;

const current = new AsyncLocalStorage<string>();

/** The id of the request that this code runs for. Send it on calls to another service. */
export const currentRequestId = () => current.getStore();

/**
 * Writes one JSON line for each request. Call it before Nest adds the routes.
 *
 * Not the Fastify logger: it writes the query string, and sign-in URLs carry secrets there.
 * `trustId` takes the id of the caller. Only for a service that the public cannot reach.
 */
export function logRequests(server: FastifyInstance, { trustId = false } = {}) {
  const ids = new WeakMap<object, string>();

  server.addHook('onRequest', (request, reply, done) => {
    const start = performance.now();
    const given = request.headers[REQUEST_ID_HEADER];
    const requestId =
      trustId && typeof given === 'string' && UUID.test(given)
        ? given
        : randomUUID();
    ids.set(request, requestId);
    reply.header(REQUEST_ID_HEADER, requestId);

    const path = request.url.split('?', 1)[0];
    // `close` also comes when the client leaves early. The onResponse hook does not.
    reply.raw.once('close', () => {
      const { statusCode, headersSent, writableFinished } = reply.raw;
      if (path === '/health' && writableFinished && statusCode < 400) return;
      console.log(
        JSON.stringify({
          time: new Date().toISOString(),
          msg: 'request',
          requestId,
          method: request.method,
          path,
          status: headersSent ? statusCode : null,
          ms: Math.round(performance.now() - start),
          ...(!writableFinished && { aborted: true }),
        }),
      );
    });
    done();
  });

  // Not in onRequest: reading the body loses the context.
  server.addHook('preHandler', (request, _reply, done) => {
    current.run(ids.get(request)!, done);
  });
}
