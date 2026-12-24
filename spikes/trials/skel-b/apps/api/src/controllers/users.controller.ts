import type { FastifyPluginAsync } from 'fastify';
import type { Repos } from '@rnb/db';
import type { CreateUserDto } from '../dto/users.dto';
import { createUsersService } from '../services/users.service';

export const usersController = (repos: Repos): FastifyPluginAsync => async (app) => {
  const service = createUsersService(repos.users);

  app.post<{ Body: CreateUserDto }>('/users', async (req, reply) => {
    if (typeof req.body?.name !== 'string' || !req.body.name) return reply.code(400).send({ error: 'name required' });
    return reply.code(201).send(await service.create(req.body));
  });

  app.get<{ Params: { id: string } }>('/users/:id', async (req, reply) => {
    const user = await service.get(Number(req.params.id));
    return user ?? reply.code(404).send({ error: 'not found' });
  });
};
