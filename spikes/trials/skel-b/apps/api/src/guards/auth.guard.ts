import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserRepository } from '@rnb/db';

declare module 'fastify' {
  interface FastifyRequest {
    userId: number;
  }
}

/** Fake auth: `Authorization: Bearer <user id>`. */
export function requireUser(users: UserRepository) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const match = /^Bearer (\d+)$/.exec(req.headers.authorization ?? '');
    const user = match ? await users.get(Number(match[1])) : undefined;
    if (!user) return reply.code(401).send({ error: 'unauthorized' });
    req.userId = user.id;
  };
}
