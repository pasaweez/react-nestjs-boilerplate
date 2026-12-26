// The public paths and cookie names under BASE_PATH.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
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

  it('health and internal routes stay outside B', () =>
    shop(async (app) => {
      const user = await signUp(app, 'a@example.test', '/shop');
      const userId = (await user.get('/shop/api/v1/me')).body!.id;
      const { body } = await user.post('/shop/api/auth/api-key/create', {
        name: 'k',
      });
      const verify = (url: string) =>
        app.inject({
          method: 'POST',
          url,
          headers: { 'x-internal-token': testEnv.INTERNAL_TOKEN },
          payload: { key: body!.key as string },
        });
      expect((await app.inject({ url: '/health' })).statusCode).toBe(200);
      const found = await verify('/internal/api-keys/verify');
      expect(found.statusCode).toBe(200);
      expect(found.json()).toEqual({ userId });
      expect((await app.inject({ url: '/shop/health' })).statusCode).toBe(404);
      expect((await verify('/shop/internal/api-keys/verify')).statusCode).toBe(
        404,
      );
    }));

  it('the API reference is under B/api/docs', () =>
    shop(async (app) => {
      const page = await app.inject({ url: '/shop/api/docs' });
      expect(page.statusCode).toBe(200);
      expect(page.body).toContain('data-url="/shop/api/docs/openapi.json"');
      const document = await app.inject({
        url: '/shop/api/docs/openapi.json',
      });
      expect(document.statusCode).toBe(200);
      expect(document.json()).toEqual(
        JSON.parse(
          readFileSync(new URL('../../openapi.json', import.meta.url), 'utf8'),
        ),
      );
    }));

  it('the session token route stays off', () =>
    shop(async (app) => {
      const user = await signUp(app, 'a@example.test', '/shop');
      expect((await user.get('/shop/api/auth/get-session')).status).toBe(200);
      expect((await user.get('/shop/api/auth/token')).status).toBe(404);
    }));

  it('the OIDC callback is under B', async () => {
    let issuer = '';
    const provider = createServer((_req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(
        JSON.stringify({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          userinfo_endpoint: `${issuer}/userinfo`,
          jwks_uri: `${issuer}/jwks`,
        }),
      );
    });
    await new Promise<void>((done) => provider.listen(0, '127.0.0.1', done));
    issuer = `http://127.0.0.1:${(provider.address() as AddressInfo).port}`;
    try {
      await withApp(
        { BASE_PATH: '/shop', OIDC_ISSUER: issuer },
        async (app) => {
          const start = await new Client(app).post(
            '/shop/api/auth/sign-in/social',
            { provider: 'oidc', callbackURL: 'http://web.test/shop/app/' },
          );
          expect(start.status).toBe(200);
          const url = new URL(start.body!.url as string);
          expect(url.searchParams.get('redirect_uri')).toBe(
            'http://api.test/shop/api/auth/callback/oidc',
          );
        },
      );
    } finally {
      provider.close();
    }
  });

  it('the session cookie name carries B', async () => {
    for (const [basePath, name] of [
      ['', 'better-auth.session_token'],
      ['/shop', 'shop.session_token'],
      ['/a/b', 'a_b.session_token'],
    ])
      await withApp({ BASE_PATH: basePath }, async (app) => {
        const user = await signUp(app, 'a@example.test', basePath);
        expect([...user.cookies.keys()]).toEqual([name]);
      });
  });

  it('an https cookie name carries B after __Secure-', async () => {
    for (const [basePath, name] of [
      ['/shop', '__Secure-shop.session_token'],
      ['', '__Secure-better-auth.session_token'],
    ])
      await withApp(
        { BASE_PATH: basePath, API_URL: 'https://api.test' },
        async (app) => {
          const user = await signUp(app, 'a@example.test', basePath);
          expect([...user.cookies.keys()]).toEqual([name]);
        },
      );
  });

  it('a session under the default cookie name is refused', () =>
    shop(async (app) => {
      const user = await signUp(app, 'a@example.test', '/shop');
      const [token] = user.cookies.values();
      const as = (name: string) =>
        new Client(app).send('GET', '/shop/api/v1/me', undefined, {
          cookie: `${name}=${token}`,
        });
      expect((await as('shop.session_token')).status).toBe(200);
      expect((await as('better-auth.session_token')).status).toBe(401);
    }));

  it('sign-out under B clears the cookie and ends the session', () =>
    shop(async (app) => {
      const user = await signUp(app, 'a@example.test', '/shop');
      const old = user.cookieHeader();
      const out = await user.post('/shop/api/auth/sign-out');
      expect(out.status).toBe(200);
      expect([out.headers['set-cookie']].flat().join('\n')).toMatch(
        /^shop\.session_token=;.*Max-Age=0/im,
      );
      const me = await new Client(app).send(
        'GET',
        '/shop/api/v1/me',
        undefined,
        { cookie: old },
      );
      expect(me.status).toBe(401);
      await user.post('/shop/api/auth/sign-in/email', {
        email: 'a@example.test',
        password: PASSWORD,
      });
      expect((await user.get('/shop/api/v1/me')).status).toBe(200);
    }));
});
