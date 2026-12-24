import type { FastifyPluginAsync } from 'fastify';
import type { Repos } from '@rnb/db';
import type { ListQuakesQuery } from './quakes.dto';
import { createQuakesService } from './quakes.service';

export const quakesController = (repos: Repos): FastifyPluginAsync => async (app) => {
  const service = createQuakesService(repos.quakes);

  app.get<{ Querystring: ListQuakesQuery }>('/quakes', async (req) =>
    service.listRecent(req.query.limit ? Number(req.query.limit) : undefined),
  );
};
