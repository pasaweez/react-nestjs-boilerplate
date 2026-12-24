import Fastify from 'fastify';
import type { Kysely } from 'kysely';
import { createRepos, type Database } from '@rnb/db';
import { areasController } from './controllers/watch-areas.controller';
import { quakesController } from './controllers/quakes.controller';
import { usersController } from './controllers/users.controller';
import { registerErrorHandler } from './filters/error.filter';

export function buildApp(db: Kysely<Database>) {
  const repos = createRepos(db);
  const app = Fastify();
  registerErrorHandler(app);
  app.register(usersController(repos));
  app.register(areasController(repos));
  app.register(quakesController(repos));
  return app;
}
