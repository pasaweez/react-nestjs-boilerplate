import { serve } from '@hono/node-server';
import { createRepo } from '@rnb/db';
import { buildApp } from './app.js';

const type = (process.env.DB_TYPE ?? 'sqlite') as 'sqlite' | 'mongodb';
const repo = await createRepo(
  type,
  process.env.DB_URL ??
    (type === 'sqlite' ? 'api.sqlite' : 'mongodb://127.0.0.1:27017'),
);
serve({
  fetch: buildApp(repo).fetch,
  port: Number(process.env.PORT ?? 56501),
  hostname: process.env.HOST ?? '127.0.0.1',
});
