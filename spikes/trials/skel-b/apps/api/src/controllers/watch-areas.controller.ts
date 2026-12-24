import type { FastifyPluginAsync } from 'fastify';
import type { Repos } from '@rnb/db';
import { requireUser } from '../guards/auth.guard';
import type { CreateAreaDto } from '../dto/watch-areas.dto';
import { createAreasService } from '../services/watch-areas.service';

export const areasController = (repos: Repos): FastifyPluginAsync => async (app) => {
  const service = createAreasService(repos.watchAreas);
  app.addHook('preHandler', requireUser(repos.users));

  app.post<{ Body: CreateAreaDto }>('/areas', async (req, reply) => {
    const { name, minMagnitude } = req.body ?? {};
    if (typeof name !== 'string' || typeof minMagnitude !== 'number') return reply.code(400).send({ error: 'name and minMagnitude required' });
    return reply.code(201).send(await service.create(req.userId, { name, minMagnitude }));
  });

  app.get('/areas', async (req) => service.listByUser(req.userId));
};
