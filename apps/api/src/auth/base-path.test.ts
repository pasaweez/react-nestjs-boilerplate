// The public paths and cookie names under BASE_PATH.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Client, PASSWORD, signUp, startTestApp, testEnv } from '../testing.ts';

async function withApp(
  env: Record<string, string>,
  run: (app: NestFastifyApplication) => Promise<void>,
) {
  const test = await startTestApp({ env });
  try {
    await run(test.app);
  } finally {
    await test.close();
  }
}
const shop = (run: (app: NestFastifyApplication) => Promise<void>) =>
  withApp({ BASE_PATH: '/shop' }, run);

describe('BASE_PATH', { timeout: 60_000 }, () => {
  it('private routes are under B/api/v1', () =>
    shop(async (app) => {
      const user = await signUp(app, 'a@example.test', '/shop');
      const me = await user.get('/shop/api/v1/me');
      expect(me.status).toBe(200);
      expect(me.body).toMatchObject({ email: 'a@example.test' });
      expect((await user.get('/api/v1/me')).status).toBe(404);
      expect((await user.get('/shop/v1/me')).status).toBe(404);
    }));

  it('an empty B gives /api', () =>
    withApp({}, async (app) => {
      const user = await signUp(app, 'a@example.test');
      expect((await user.get('/api/v1/me')).status).toBe(200);
      expect((await user.get('/v1/me')).status).toBe(404);
    }));
});
