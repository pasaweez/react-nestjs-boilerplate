// Test helpers: events listening on a free port, and api pointed at it.
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { startTestApp, testEnv } from '../../../apps/api/src/testing.ts';
import { createApp } from '../../../apps/events/src/app.ts';
import { parseConfig } from '../../../apps/events/src/config.ts';
import { MONGO_URL } from './mongo.ts';
import { REDIS_URL } from './redis.ts';

export const TOKEN = testEnv.INTERNAL_TOKEN;

export async function startStack(adapter = new FastifyAdapter()) {
  const events = await createApp(
    parseConfig({ EVENTS_DATABASE_URL: MONGO_URL, INTERNAL_TOKEN: TOKEN }),
    adapter,
  );
  await events.listen(0, '127.0.0.1');
  const api = await startTestApp({
    env: { EVENTS_URL: await events.getUrl(), REDIS_URL },
  });
  return {
    events,
    api: api.app,
    db: api.db,
    databaseUrl: api.url,
    async close() {
      await api.close();
      await events.close();
    },
  };
}
