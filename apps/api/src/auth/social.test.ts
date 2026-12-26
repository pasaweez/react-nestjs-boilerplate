import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, startTestApp, testEnv, WEB } from '../testing.ts';

const IMAGE = 'ghcr.io/navikt/mock-oauth2-server:8.1.0';
const docker = (...args: string[]) =>
  execFileSync('docker', args, { encoding: 'utf8', stdio: 'pipe' }).trim();

let hasDocker = true;
try {
  docker('info');
} catch {
  hasDocker = false;
  console.warn('SKIPPED K1 social sign-in: docker is not available');
}

describe.skipIf(!hasDocker)('K1 social sign-in (mock OIDC)', () => {
  let container: string | undefined;
  let test: Awaited<ReturnType<typeof startTestApp>>;
  let issuer: string;

  beforeAll(async () => {
    container = docker('run', '-d', '--rm', '-p', '127.0.0.1::8080', IMAGE);
    const port = docker('port', container, '8080/tcp').split(':').at(-1);
    issuer = `http://127.0.0.1:${port}/default`;
    // Discovery runs when the app starts, so the provider must be up first.
    for (let tries = 0; ; tries++) {
      const up = await fetch(`${issuer}/.well-known/openid-configuration`)
        .then((r) => r.ok)
        .catch(() => false);
      if (up) break;
      if (tries > 100) throw new Error('mock OIDC provider did not start');
      await sleep(200);
    }
    test = await startTestApp({ env: { OIDC_ISSUER: issuer } });
  }, 180_000);

  afterAll(async () => {
    await test?.close();
    if (container) docker('rm', '-f', container);
  });

  /** Runs the flow up to the provider redirect back to the api. */
  async function toCallback(
    browser: Client,
    sub: string,
    authPath = '/api/auth',
    callbackURL = `${WEB}/`,
  ) {
    const start = await browser.post(`${authPath}/sign-in/social`, {
      provider: 'oidc',
      callbackURL,
      errorCallbackURL: `${WEB}/error`,
    });
    const login = await fetch(start.body!.url as string, {
      method: 'POST',
      redirect: 'manual',
      body: new URLSearchParams({
        username: sub,
        claims: JSON.stringify({
          email: `${sub}@example.test`,
          email_verified: true,
          name: sub,
        }),
      }),
    });
    const callback = new URL(login.headers.get('location')!);
    expect(callback.origin).toBe(testEnv.API_URL);
    return callback;
  }

  it('creates a new account and links it', async () => {
    const browser = new Client(test.app);
    const callback = await toCallback(browser, 'alice');
    const done = await browser.get(callback.pathname + callback.search);
    expect(done.headers.location).toBe(`${WEB}/`);
    const me = await browser.get('/api/v1/me');
    expect(me.body).toMatchObject({ email: 'alice@example.test' });
    expect(
      await test.db.client.account.findMany({
        where: { providerId: 'oidc' },
        select: { accountId: true, userId: true },
      }),
    ).toEqual([{ accountId: 'alice', userId: me.body!.id }]);
  });

  it('returns under B/app when BASE_PATH is set', async () => {
    const shop = await startTestApp({
      env: { OIDC_ISSUER: issuer, BASE_PATH: '/shop' },
    });
    try {
      const browser = new Client(shop.app);
      const callback = await toCallback(
        browser,
        'bob',
        '/shop/api/auth',
        'http://web.test/shop/app/',
      );
      expect(callback.pathname).toMatch(/^\/shop\/api\/auth\//);
      const done = await browser.get(callback.pathname + callback.search);
      expect(done.headers.location).toBe('http://web.test/shop/app/');
      expect([...browser.cookies.keys()]).toContain('shop.session_token');
    } finally {
      await shop.close();
    }
  }, 60_000);

  it('returns an error for a tampered state parameter', async () => {
    const users = await test.db.client.user.count();
    const browser = new Client(test.app);
    const callback = await toCallback(browser, 'mallory');
    const state = callback.searchParams.get('state')!;
    callback.searchParams.set(
      'state',
      state.slice(0, -2) + (state.endsWith('AA') ? 'BB' : 'AA'),
    );
    const done = await browser.get(callback.pathname + callback.search);
    expect(done.status).toBe(302);
    expect(done.headers.location).toMatch(/error/);
    expect((await browser.get('/api/v1/me')).status).toBe(401);
    expect(await test.db.client.user.count()).toBe(users);
  });
});
