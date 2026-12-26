import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, PASSWORD, signUp, startTestApp } from '../testing.ts';
import { AUTH, type Auth } from './auth.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
}, 60_000);
afterAll(() => test.close());

describe('K1 account and sign-in', () => {
  it('stores the password as argon2id', async () => {
    await signUp(test.app, 'hash@example.test');
    const account = await test.db.client.account.findFirstOrThrow({
      where: { user: { email: 'hash@example.test' } },
    });
    expect(account.password).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });

  it('refuses a signed-out cookie at 0 s and at 5 s', async () => {
    const browser = await signUp(test.app, 'out@example.test');
    const saved = browser.cookieHeader();
    const replay = () =>
      new Client(test.app).send('GET', '/api/v1/me', undefined, {
        cookie: saved,
      });

    const before = await replay();
    expect(before.status).toBe(200);
    expect(before.body).toEqual({
      id: expect.any(String) as string,
      email: 'out@example.test',
    });

    expect((await browser.post('/api/auth/sign-out')).status).toBe(200);
    expect((await replay()).status).toBe(401);
    await sleep(5000);
    expect((await replay()).status).toBe(401);
  }, 20_000);

  it('signs in with a password and refuses a wrong one', async () => {
    await signUp(test.app, 'in@example.test');
    const browser = new Client(test.app);
    const signIn = (password: string) =>
      browser.post('/api/auth/sign-in/email', {
        email: 'in@example.test',
        password,
      });
    expect((await signIn('wrong password!')).status).toBe(401);
    expect((await signIn(PASSWORD)).status).toBe(200);
    expect((await browser.get('/api/v1/me')).status).toBe(200);
  });

  it('serves passkey register options and verifies an API key past the default limit', async () => {
    const browser = await signUp(test.app, 'keys@example.test');
    const register = await browser.get(
      '/api/auth/passkey/generate-register-options',
    );
    expect(register.status).toBe(200);
    expect(register.body).toMatchObject({
      authenticatorSelection: { userVerification: 'required' },
    });
    const authenticate = await browser.get(
      '/api/auth/passkey/generate-authenticate-options',
    );
    expect(authenticate.body).toMatchObject({ userVerification: 'required' });
    const created = await browser.post('/api/auth/api-key/create', {});
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({
      rateLimitMax: 600,
      rateLimitTimeWindow: 60_000,
    });
    // verify counts requests with a guarded atomic update. The library default stops at 10.
    const { api } = test.app.get<Auth>(AUTH);
    const key = created.body!.key as string;
    for (let i = 0; i < 12; i++) {
      const result = await api.verifyApiKey({ body: { key } });
      expect(result.valid).toBe(true);
    }
    const row = await test.db.client.apikey.findFirstOrThrow();
    expect(row.requestCount).toBe(12);
  });
});

describe('K2 OAuth clients', () => {
  it('refuses client creation by a signed-in user and dynamic registration', async () => {
    const browser = await signUp(test.app, 'oauth@example.test');
    expect((await browser.get('/api/v1/me')).status).toBe(200);
    const client = {
      client_name: 'x',
      redirect_uris: ['http://127.0.0.1:8090/callback'],
      token_endpoint_auth_method: 'none',
      application_type: 'native',
    };
    const create = await browser.post('/api/auth/oauth2/create-client', client);
    expect(create.status).toBe(401);
    const register = await browser.post('/api/auth/oauth2/register', client);
    expect(register.status).toBe(403);
    expect(await test.db.client.oauthClient.count()).toBe(0);
  });
});
