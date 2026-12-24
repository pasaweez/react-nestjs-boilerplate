import { serve } from '@hono/node-server';
import { app } from './app.mjs';
serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 56410), hostname: '127.0.0.1' });
