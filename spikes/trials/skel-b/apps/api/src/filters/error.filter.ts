import type { FastifyInstance } from 'fastify';

export function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler((err, _req, reply) => {
    reply.code(500).send({ error: 'internal', message: err instanceof Error ? err.message : 'unknown' });
  });
}
