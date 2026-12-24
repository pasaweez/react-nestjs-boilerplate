import Fastify from 'fastify';
import type { Kysely } from 'kysely';
import { createRepos, type Database } from '@rnb/db';
import { areasController } from './features/watch-areas/watch-areas.controller';
import { quakesController } from './features/quakes/quakes.controller';
import { usersController } from './features/users/users.controller';
import { registerErrorHandler } from './shared/error-handler';

export function buildApp(db: Kysely<Database>) {
  const repos = createRepos(db);
  const app = Fastify();
  registerErrorHandler(app);
  app.register(usersController(repos));
  app.register(areasController(repos));
  app.register(quakesController(repos));
  return app;
}
