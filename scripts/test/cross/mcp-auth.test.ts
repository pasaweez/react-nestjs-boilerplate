// K4: api and mcp as two servers, the official SDK client, a real code + PKCE flow.
import { createHash, randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { decodeJwt } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedMcpClient } from '../../../apps/api/scripts/seed-mcp-client.ts';
import { parseConfig as parseApiConfig } from '../../../apps/api/src/config.ts';
import {
  PASSWORD,
  signUp,
  testEnv,
  type Client as Browser,
} from '../../../apps/api/src/testing.ts';
import { connect, startMcpStack } from './mcp-harness.ts';

const REDIRECT = 'http://127.0.0.1:8090/callback';

async function startStack(apiEnv: Record<string, string> = {}) {
  const { api, env, mcpUrl, close } = await startMcpStack(apiEnv);
  const basePath = apiEnv.BASE_PATH ?? '';
  const email = 'mcp@example.test';
  const browser = await signUp(api.app, email, basePath);
  const userId = (await browser.get(`${basePath}/api/v1/me`)).body
    ?.id as string;
  const config = parseApiConfig({ ...testEnv, ...env, DATABASE_URL: api.url });
  const seed = () =>
    seedMcpClient(config, {
      email,
      password: PASSWORD,
      name: 'test-client',
      redirectUris: [REDIRECT],
    });
  const { clientId } = await seed();

  return {
    api,
    basePath,
    mcpUrl,
    browser,
    userId,
    clientId,
    seed,
    close,
  };
}
type Stack = Awaited<ReturnType<typeof startStack>>;

async function token(stack: Stack, form: Record<string, string>) {
  const response = await stack.api.app.inject({
    method: 'POST',
    url: `${stack.basePath}/api/auth/oauth2/token`,
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: new URLSearchParams({
      client_id: stack.clientId,
      ...form,
    }).toString(),
  });
  return {
    status: response.statusCode,
    body: response.json<{
      access_token: string;
      refresh_token: string;
      error?: string;
    }>(),
  };
}

const refresh = (stack: Stack, refreshToken: string) =>
  token(stack, {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    resource: stack.mcpUrl,
  });

/** The redirect of a Better Auth answer: a 302, or `{ url }` for a non-browser caller. */
const target = (response: Awaited<ReturnType<Browser['send']>>) =>
  new URL(
    (response.headers.location ?? response.body?.url) as string,
    testEnv.API_URL,
  );

async function authorize(stack: Stack, resource: string) {
  const verifier = randomBytes(32).toString('base64url');
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: stack.clientId,
    redirect_uri: REDIRECT,
    scope: 'openid offline_access',
    state: 's',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    resource,
  });
  let url = target(
    await stack.browser.get(
      `${stack.basePath}/api/auth/oauth2/authorize?${query}`,
    ),
  );
  if (url.origin === testEnv.WEB_URL && url.pathname.endsWith('/consent'))
    url = target(
      await stack.browser.post(`${stack.basePath}/api/auth/oauth2/consent`, {
        accept: true,
        oauth_query: url.search.slice(1),
      }),
    );
  // Anything else means a step was skipped with no error.
  if (url.origin + url.pathname !== REDIRECT)
    throw new Error(`unexpected redirect ${url.origin}${url.pathname}`);
  return { url, verifier };
}

async function signIn(stack: Stack) {
  const { url, verifier } = await authorize(stack, stack.mcpUrl);
  const result = await token(stack, {
    grant_type: 'authorization_code',
    code: url.searchParams.get('code')!,
    redirect_uri: REDIRECT,
    code_verifier: verifier,
    resource: stack.mcpUrl,
  });
  expect(result.status).toBe(200);
  return result.body;
}

const post = (url: string, headers: Record<string, string> = {}) =>
  fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });

const bearer = (value: string) => ({ authorization: `Bearer ${value}` });

/** Connects with the SDK client, lists the tools and calls whoami. */
async function whoami(stack: Stack, credential: string) {
  const client = await connect(stack.mcpUrl, credential);
  try {
    const { tools } = await client.listTools();
    // Examples may add tools; the core tool must be there.
    expect(tools.map((tool) => tool.name)).toContain('whoami');
    const { content } = await client.callTool({
      name: 'whoami',
      arguments: {},
    });
    return JSON.parse((content as { text: string }[])[0].text) as object;
  } finally {
    await client.close();
  }
}

describe('K4 MCP auth', () => {
  let stack: Stack;
  beforeAll(async () => {
    stack = await startStack();
  }, 60_000);
  afterAll(() => stack.close());

  it('takes a client from discovery to whoami with an OAuth token', async () => {
    const challenge = await post(stack.mcpUrl);
    const metadataUrl = /resource_metadata="([^"]+)"/.exec(
      challenge.headers.get('www-authenticate') ?? '',
    )![1];
    expect(metadataUrl).toBe(
      new URL('/.well-known/oauth-protected-resource/mcp', stack.mcpUrl).href,
    );
    const metadata = (await (await fetch(metadataUrl)).json()) as {
      resource: string;
      authorization_servers: string[];
    };
    expect(metadata.resource).toBe(stack.mcpUrl);

    // RFC 8414: the well-known part goes before the issuer path.
    const issuer = new URL(metadata.authorization_servers[0]);
    // RFC 8414 puts the well-known part before the issuer path, OpenID Discovery after it.
    for (const path of [
      `/.well-known/oauth-authorization-server${issuer.pathname}`,
      `${issuer.pathname}/.well-known/openid-configuration`,
    ]) {
      const response = await stack.browser.get(path);
      expect(response.status, path).toBe(200);
      expect(response.body).toMatchObject({ issuer: issuer.href });
      expect(response.body?.scopes_supported).toContain('offline_access');
      expect(response.body?.registration_endpoint).toBeUndefined();
    }

    const { access_token } = await signIn(stack);
    expect(decodeJwt(access_token).iss).toBe(issuer.href);
    await expect(whoami(stack, access_token)).resolves.toEqual({
      userId: stack.userId,
    });
  });

  it('refuses no token, a tampered JWT, a session cookie, and a token for another resource', async () => {
    const none = await post(stack.mcpUrl);
    expect(none.status).toBe(401);
    expect(none.headers.get('www-authenticate')).toBe(
      `Bearer resource_metadata="${new URL('/.well-known/oauth-protected-resource/mcp', stack.mcpUrl).href}"`,
    );

    const { access_token } = await signIn(stack);
    expect((await post(stack.mcpUrl, bearer(access_token))).status).toBe(200);
    const [header, , signature] = access_token.split('.');
    const forged = Buffer.from(
      JSON.stringify({ ...decodeJwt(access_token), sub: 'attacker' }),
    ).toString('base64url');
    const tampered = `${header}.${forged}.${signature}`;
    expect((await post(stack.mcpUrl, bearer(tampered))).status).toBe(401);
    expect(
      (await post(stack.mcpUrl, { cookie: stack.browser.cookieHeader() }))
        .status,
    ).toBe(401);

    // api issues nothing for a resource it does not know.
    const { url } = await authorize(stack, 'http://evil.test/mcp');
    expect(url.searchParams.get('error')).toBe('invalid_target');
    expect(url.searchParams.get('code')).toBeNull();
  });

  it('keeps the offline_access refresh token after sign-out', async () => {
    const { refresh_token } = await signIn(stack);
    expect((await stack.browser.post('/api/auth/sign-out')).status).toBe(200);
    expect((await stack.browser.get('/api/v1/me')).status).toBe(401);
    expect((await refresh(stack, refresh_token)).status).toBe(200);
    // The other tests share this browser: sign in again.
    const signedIn = await stack.browser.post('/api/auth/sign-in/email', {
      email: 'mcp@example.test',
      password: PASSWORD,
    });
    expect(signedIn.status).toBe(200);
  });

  it('refuses a refresh token used twice', async () => {
    const { refresh_token } = await signIn(stack);
    expect((await refresh(stack, refresh_token)).status).toBe(200);
    const again = await refresh(stack, refresh_token);
    expect(again.status).toBe(400);
    expect(again.body.error).toBe('invalid_grant');
  });

  it('has client registration off, and lets no user create a client', async () => {
    const body = { client_name: 'x', redirect_uris: [REDIRECT] };
    for (const browser of [stack.browser, undefined]) {
      const response = await stack.api.app.inject({
        method: 'POST',
        url: '/api/auth/oauth2/register',
        headers: {
          origin: testEnv.WEB_URL,
          cookie: browser?.cookieHeader() ?? '',
        },
        payload: body,
      });
      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({ error: 'access_denied' });
    }
    const create = await stack.browser.post(
      '/api/auth/oauth2/create-client',
      body,
    );
    expect(create.status).toBe(401);
  });

  it('seeds the client once', async () => {
    await expect(stack.seed()).resolves.toEqual({
      clientId: stack.clientId,
      created: false,
    });
  });

  it('takes a valid API key, and refuses a wrong or deleted one', async () => {
    const created = await stack.browser.post('/api/auth/api-key/create', {
      name: 'mcp',
    });
    const key = created.body?.key as string;
    await expect(whoami(stack, key)).resolves.toEqual({
      userId: stack.userId,
    });
    expect((await post(stack.mcpUrl, bearer(`${key}x`))).status).toBe(401);
    await stack.browser.post('/api/auth/api-key/delete', {
      keyId: created.body?.id,
    });
    const revoked = await post(stack.mcpUrl, bearer(key));
    expect(revoked.status).toBe(401);
    expect(revoked.headers.get('www-authenticate')).toContain('invalid_token');
  });

  it('answers 429, not 401, when a key is over its rate limit', async () => {
    const created = await stack.browser.post('/api/auth/api-key/create', {
      name: 'busy',
    });
    const key = created.body?.key as string;
    // The limit in auth.ts: 600 requests per 60 s for each key.
    for (let i = 0; i < 600; i++)
      await stack.api.app.inject({
        method: 'POST',
        url: '/internal/api-keys/verify',
        headers: { 'x-internal-token': testEnv.INTERNAL_TOKEN },
        payload: { key },
      });
    expect((await post(stack.mcpUrl, bearer(key))).status).toBe(429);
  });

  it('opens key verification with the internal token only', async () => {
    const created = await stack.browser.post('/api/auth/api-key/create', {
      name: 'mcp',
    });
    const verify = (headers: Record<string, string>) =>
      stack.api.app.inject({
        method: 'POST',
        url: '/internal/api-keys/verify',
        headers,
        payload: { key: created.body?.key as string },
      });
    const refused: Record<string, string>[] = [
      {},
      { cookie: stack.browser.cookieHeader(), origin: testEnv.WEB_URL },
      { 'x-internal-token': 'x'.repeat(testEnv.INTERNAL_TOKEN.length) },
    ];
    for (const headers of refused)
      expect((await verify(headers)).statusCode).toBe(401);
    const allowed = await verify({
      'x-internal-token': testEnv.INTERNAL_TOKEN,
    });
    expect(allowed.statusCode).toBe(200);
    expect(allowed.json()).toEqual({ userId: stack.userId });
  });

  it('refuses a foreign Origin or Host before it looks at the token', async () => {
    const { access_token } = await signIn(stack);
    // node:http: fetch does not let a caller set Host.
    const status = (headers: Record<string, string>) =>
      new Promise<number>((done, fail) => {
        request(
          stack.mcpUrl,
          { method: 'POST', headers: { ...bearer(access_token), ...headers } },
          (response) => {
            response.resume();
            done(response.statusCode!);
          },
        )
          .on('error', fail)
          .end('{}');
      });
    expect(await status({ origin: 'http://evil.test' })).toBe(403);
    expect(await status({ host: 'evil.test' })).toBe(403);
    expect(await status({ host: '127.0.0.1:1' })).toBe(403);
  });
});

describe('K4 revoke a connected app (ASVS 10.4.9)', () => {
  let stack: Stack;
  beforeAll(async () => {
    stack = await startStack();
  }, 60_000);
  afterAll(() => stack.close());

  it('stops the refresh grant for the owner only', async () => {
    const first = await signIn(stack);
    const listed = await stack.browser.get('/api/v1/connected-apps');
    const apps = listed.body as unknown as { id: string; scopes: string[] }[];
    expect(apps).toEqual([
      expect.objectContaining({ scopes: ['openid', 'offline_access'] }),
    ]);
    const url = `/api/v1/connected-apps/${apps[0].id}`;

    const other = await signUp(stack.api.app, 'other@example.test');
    expect((await other.get('/api/v1/connected-apps')).body).toEqual([]);
    expect((await other.send('DELETE', url)).status).toBe(404);
    const next = await refresh(stack, first.refresh_token);
    expect(next.status).toBe(200);

    expect((await stack.browser.send('DELETE', url)).status).toBe(204);
    const refused = await refresh(stack, next.body.refresh_token);
    expect(refused.status).toBe(400);
    expect(refused.body.error).toBe('invalid_grant');
    expect((await stack.browser.get('/api/v1/connected-apps')).body).toEqual(
      [],
    );
  });
});

describe('K4 access token life', () => {
  let stack: Stack;
  beforeAll(async () => {
    stack = await startStack({ MCP_ACCESS_TOKEN_TTL: '60' });
  }, 60_000);
  afterAll(() => stack.close());

  it('accepts the token at 30 s, refuses it at 61 s, and a refresh works', async () => {
    const { access_token, refresh_token } = await signIn(stack);
    const { iat, exp } = decodeJwt(access_token);
    expect(exp! - iat!).toBe(60);
    const until = (seconds: number) =>
      new Promise((done) =>
        setTimeout(done, (iat! + seconds) * 1000 - Date.now()),
      );

    await until(30);
    await expect(whoami(stack, access_token)).resolves.toEqual({
      userId: stack.userId,
    });
    await until(61);
    expect((await post(stack.mcpUrl, bearer(access_token))).status).toBe(401);

    const next = await refresh(stack, refresh_token);
    expect(next.status).toBe(200);
    expect(
      (await post(stack.mcpUrl, bearer(next.body.access_token))).status,
    ).toBe(200);
  }, 90_000);
});

describe('K4 MCP under BASE_PATH', () => {
  let stack: Awaited<ReturnType<typeof startMcpStack>>;
  beforeAll(async () => {
    stack = await startMcpStack({ BASE_PATH: '/shop' });
  }, 60_000);
  afterAll(() => stack.close());

  it('has the authorization server metadata after the well-known part', async () => {
    const get = (url: string) => stack.api.app.inject({ url });
    const issuer = 'http://api.test/shop/api/auth';
    const rfc8414 = await get(
      '/.well-known/oauth-authorization-server/shop/api/auth',
    );
    expect(rfc8414.statusCode).toBe(200);
    expect(rfc8414.json()).toMatchObject({ issuer });
    expect(
      (await get('/shop/api/auth/.well-known/openid-configuration')).statusCode,
    ).toBe(200);
    expect(
      (await get('/.well-known/oauth-authorization-server/api/auth'))
        .statusCode,
    ).toBe(404);
  });

  it('serves mcp and its metadata under the prefix only', async () => {
    const origin = new URL(stack.mcpUrl).origin;
    const metadataUrl = `${origin}/.well-known/oauth-protected-resource/shop/mcp`;

    const none = await post(`${origin}/shop/mcp`);
    expect(none.status).toBe(401);
    expect(none.headers.get('www-authenticate')).toBe(
      `Bearer resource_metadata="${metadataUrl}"`,
    );
    expect((await post(`${origin}/mcp`)).status).toBe(404);

    await expect((await fetch(metadataUrl)).json()).resolves.toMatchObject({
      resource: `${origin}/shop/mcp`,
      authorization_servers: ['http://api.test/shop/api/auth'],
    });
  });
});

describe('K4 OAuth and API keys under BASE_PATH', () => {
  let stack: Stack;
  beforeAll(async () => {
    stack = await startStack({ BASE_PATH: '/shop' });
  }, 60_000);
  afterAll(() => stack.close());

  it('gives a token for the resource under B, and for no other', async () => {
    const origin = new URL(stack.mcpUrl).origin;
    const { access_token } = await signIn(stack);
    expect([decodeJwt(access_token).aud].flat()).toContain(
      `${origin}/shop/mcp`,
    );
    await expect(whoami(stack, access_token)).resolves.toEqual({
      userId: stack.userId,
    });

    const { url } = await authorize(stack, `${origin}/mcp`);
    expect(url.searchParams.get('error')).toBe('invalid_target');
    expect(url.searchParams.get('code')).toBeNull();
  });

  it('sends a client to the sign-in and consent pages under B/app', async () => {
    const origin = new URL(stack.mcpUrl).origin;
    const query = new URLSearchParams({
      response_type: 'code',
      client_id: stack.clientId,
      redirect_uri: REDIRECT,
      scope: 'openid offline_access',
      state: 's',
      code_challenge: createHash('sha256')
        .update('verifier')
        .digest('base64url'),
      code_challenge_method: 'S256',
      resource: `${origin}/shop/mcp`,
    });
    const authorizeUrl = `/shop/api/auth/oauth2/authorize?${query}`;
    const signInPage = new URL(
      (await stack.api.app.inject({ url: authorizeUrl })).headers
        .location as string,
    );
    expect(signInPage.origin + signInPage.pathname).toBe(
      'http://web.test/shop/app/sign-in',
    );
    expect(signInPage.searchParams.get('sig')).toBeTruthy();

    // A new user, so no consent is saved yet.
    const user = await signUp(stack.api.app, 'consent@example.test', '/shop');
    const consentPage = target(await user.get(authorizeUrl));
    expect(consentPage.origin + consentPage.pathname).toBe(
      'http://web.test/shop/app/consent',
    );
    const done = target(
      await user.post('/shop/api/auth/oauth2/consent', {
        accept: true,
        oauth_query: consentPage.search.slice(1),
      }),
    );
    expect(done.origin + done.pathname).toBe(REDIRECT);
    expect(done.searchParams.get('code')).toBeTruthy();
  });

  it('takes an API key made under B', async () => {
    const created = await stack.browser.post('/shop/api/auth/api-key/create', {
      name: 'mcp',
    });
    await expect(whoami(stack, created.body?.key as string)).resolves.toEqual({
      userId: stack.userId,
    });
  });
});
