// What only the gateway can show: one port in front of web, api and mcp.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { request as httpRequest, type IncomingHttpHeaders } from 'node:http';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { sendFrom, times } from './clients.ts';
import { compose, ROOT, shop } from './compose.ts';
import { seedClient } from './helpers.ts';
import {
  BASE,
  COMPOSE,
  GATEWAY,
  PASSWORD,
  SHOP,
  SHOP_GATEWAY,
  WEB,
  REDIRECT,
} from './env.ts';

test.skip(!COMPOSE, 'needs the compose stack: pnpm test:e2e:compose');

interface Answer {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
}

/** `node:http` sends the path and `Host` as given. `fetch` and Playwright clean the path first. */
const send = (
  path: string,
  {
    at = GATEWAY,
    method = 'GET',
    headers = {},
    body,
  }: {
    at?: string;
    method?: string;
    headers?: Record<string, string>;
    body?: object;
  } = {},
) =>
  new Promise<Answer>((resolve, reject) => {
    const { hostname, port } = new URL(at);
    // The stack knows only its public host.
    const all = { host: new URL(WEB).host, ...headers };
    const request = httpRequest(
      {
        hostname,
        port,
        path,
        method,
        headers: body ? { 'content-type': 'application/json', ...all } : all,
      },
      (response) => {
        let text = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => (text += chunk));
        response.on('end', () =>
          resolve({
            status: response.statusCode!,
            headers: response.headers,
            body: text,
          }),
        );
      },
    );
    request.on('error', reject);
    request.end(body && JSON.stringify(body));
  });

/** The call mcp makes to api, with the right token: a public way to it would return `userId`. */
const verify = (path: string, at = GATEWAY) => {
  const { INTERNAL_TOKEN } = parseEnv(
    readFileSync(join(ROOT, '.env.example'), 'utf8'),
  );
  return send(path, {
    at,
    method: 'POST',
    headers: { 'x-internal-token': INTERNAL_TOKEN! },
    body: { key: 'x' },
  });
};

/** The 404 of the gateway itself: `web` adds a CSP header, `api` and `mcp` answer JSON. */
function expectGateway404(answer: Answer, path: string) {
  expect(answer.status, path).toBe(404);
  expect(answer.headers['content-type'], path).toBe('text/html');
  expect(answer.body, path).toContain('<center>nginx');
  expect(answer.headers['content-security-policy'], path).toBeUndefined();
}

/** One account for the whole file: with rate limits on, sign-up allows 3 in 10 s. */
let session: Promise<string> | undefined;
const sessionCookie = () => (session ??= newSession());

const EMAIL = `gateway-${randomUUID()}@example.test`;
/** A new account on the stack: the `Cookie` header of its session. */
async function newSession() {
  const answer = await send(`${BASE}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { origin: WEB },
    body: {
      name: 'Test',
      email: EMAIL,
      password: PASSWORD,
    },
  });
  expect(answer.status, answer.body).toBe(200);
  return answer.headers['set-cookie']!.map((c) => c.split(';')[0]).join('; ');
}

test('the public paths answer on the one port', async ({ request }) => {
  // The public origin: mcp refuses another `Host`.
  const get = (path: string) =>
    request.get(`${WEB}${path}`, { maxRedirects: 0 });

  for (const path of ['/', `${BASE}/app`]) {
    const redirect = await get(path);
    expect(redirect.status(), path).toBe(302);
    expect(redirect.headers().location, path).toBe(`${BASE}/app/`);
  }

  const app = await get(`${BASE}/app/`);
  expect(app.status()).toBe(200);
  expect(app.headers()['content-type']).toContain('text/html');

  const me = await get(`${BASE}/api/v1/me`);
  expect(me.status()).toBe(401);
  expect(me.headers()['content-type']).toContain('application/json');

  const issuer = await get(
    `/.well-known/oauth-authorization-server${BASE}/api/auth`,
  );
  expect(issuer.status()).toBe(200);
  expect(await issuer.json()).toMatchObject({
    issuer: `${WEB}${BASE}/api/auth`,
  });

  const resource = await get(
    `/.well-known/oauth-protected-resource${BASE}/mcp`,
  );
  expect(resource.status()).toBe(200);
  expect(await resource.json()).toMatchObject({
    resource: `${WEB}${BASE}/mcp`,
  });
});

interface Container {
  Service: string;
  Publishers: {
    URL: string;
    TargetPort: number;
    PublishedPort: number;
  }[];
}

test('only the gateway publishes a port', () => {
  // The running containers, one JSON object per line.
  const containers = compose(['ps', '--format', 'json'])
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as Container);
  // A port that is only exposed has PublishedPort 0.
  const published = (service: string) => {
    const container = containers.find(({ Service }) => Service === service);
    expect(container, `a running ${service} container`).toBeDefined();
    return container!.Publishers.filter((port) => port.PublishedPort > 0).map(
      (port) => `${port.URL}:${port.PublishedPort}->${port.TargetPort}`,
    );
  };

  expect(published('gateway')).toEqual(['127.0.0.1:8180->8080']);
  for (const service of ['web', 'api', 'mcp']) {
    expect(published(service), service).toEqual([]);
  }
});

test('a path that is not listed is a 404 of the gateway', async () => {
  for (const prefix of new Set(['', BASE])) {
    for (const path of ['/health', '/internal/tasks/list'])
      expectGateway404(await send(prefix + path), prefix + path);
    const path = `${prefix}/internal/api-keys/verify`;
    expectGateway404(await verify(path), path);
  }
  const bare = '/.well-known/oauth-protected-resource';
  expectGateway404(await send(bare), bare);
  for (const rest of ['/api', '/socket.io', '/apix', '/appx', '/mcp/', '/mcpx'])
    expectGateway404(await send(BASE + rest), BASE + rest);
});

test('a path cannot be written so that it reaches an internal route', async () => {
  for (const path of [
    '//internal/api-keys/verify',
    `${BASE}/api/../internal/api-keys/verify`,
    `${BASE}/api/%2e%2e/internal/api-keys/verify`,
    `${BASE}/api/..%2finternal%2fapi-keys%2fverify`,
  ]) {
    const answer = await verify(path);
    expectGateway404(answer, path);
    expect(answer.body, path).not.toContain('userId');
  }
  // These go on to api as the text they are. api does not resolve `..`, so it has no such route.
  for (const path of [
    `/internal/api-keys/verify/../../..${BASE}/api/v1/me`,
    `/internal/api-keys/verify;/../../..${BASE}/api/v1/me`,
    `${BASE}/api/..%252f..%252finternal/x`,
  ]) {
    const answer = await verify(path);
    expect(answer.status, path).toBe(404);
    expect(answer.headers['content-type'], path).toContain('application/json');
    expect(answer.body, path).not.toContain('userId');
  }
  // A gateway that cleans the path would send this to /api/v1/me: 401.
  const path = `/internal/api-keys/verify/../../..${BASE}/api/v1/me`;
  const answer = await send(path);
  expect(answer.status, path).toBe(404);
  expect(answer.headers['content-type'], path).toContain('application/json');
});

test('mcp answers on the port, and checks Host and Origin', async () => {
  const created = await send(`${BASE}/api/auth/api-key/create`, {
    method: 'POST',
    headers: { origin: WEB, cookie: await sessionCookie() },
    body: { name: 'e2e gateway' },
  });
  expect(created.status, created.body).toBe(200);
  const { key } = JSON.parse(created.body) as { key: string };
  const initialize = (headers: Record<string, string> = {}, prefix = BASE) =>
    send(`${prefix}/mcp`, {
      at: WEB,
      method: 'POST',
      headers: {
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${key}`,
        ...headers,
      },
      body: {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'e2e', version: '0' },
        },
      },
    });

  const ok = await initialize();
  expect(ok.status, ok.body).toBe(200);
  // The answer is JSON, or one server-sent event with that JSON.
  const json = /^data: (.*)$/m.exec(ok.body)?.[1] ?? ok.body;
  expect(JSON.parse(json)).toMatchObject({
    result: { serverInfo: { name: 'mcp' } },
  });

  // The same key is nothing to the other product.
  if (BASE) expect((await initialize({}, SHOP)).status).toBe(401);

  const anonymous = await send(`${BASE}/mcp`, { method: 'POST', body: {} });
  expect(anonymous.status).toBe(401);
  expect(anonymous.headers['www-authenticate']).toContain(
    `resource_metadata="${WEB}/.well-known/oauth-protected-resource${BASE}/mcp"`,
  );

  const refused: Record<string, string>[] = [
    { host: 'evil.example' },
    { origin: 'http://evil.example' },
  ];
  for (const headers of refused) {
    const answer = await initialize(headers);
    expect(answer.status, JSON.stringify(headers)).toBe(403);
    expect(JSON.parse(answer.body)).toEqual({
      error: 'forbidden_origin_or_host',
    });
  }
});

/** Connects as socket.io does. True when the server accepts the Socket.IO connection. */
const joins = (cookie: string, origin: string) =>
  new Promise<boolean>((resolve) => {
    const url = `${WEB.replace('http', 'ws')}${BASE}/socket.io/?EIO=4&transport=websocket`;
    // Node takes headers here. The DOM type does not know them.
    const socket = new WebSocket(url, {
      headers: { cookie, origin },
    } as unknown as string[]);
    const done = (joined: boolean) => {
      resolve(joined);
      socket.close();
    };
    socket.onmessage = ({ data }) => {
      // `0` opens the transport, `40` is the Socket.IO connect, `44` its refusal.
      const frame = String(data);
      if (frame.startsWith('0')) socket.send('40');
      else done(frame.startsWith('40{'));
    };
    socket.onerror = () => done(false);
    socket.onclose = () => done(false);
  });

test('the live connection upgrades, only from the origin of the app', async () => {
  const cookie = await sessionCookie();
  expect(await joins(cookie, WEB)).toBe(true);
  expect(await joins(cookie, 'http://evil.example')).toBe(false);
});

test('a long redirect of api passes the gateway', async () => {
  await sessionCookie();
  const { clientId } = await seedClient(EMAIL, 'e2e long state client');
  // The redirect to sign-in holds the whole query again.
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: REDIRECT,
    scope: 'openid offline_access',
    state: 's'.repeat(5000),
    code_challenge: 'c'.repeat(43),
    code_challenge_method: 'S256',
    resource: `${WEB}${BASE}/mcp`,
  });
  const answer = await send(`${BASE}/api/auth/oauth2/authorize?${query}`, {
    headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' },
  });
  expect(answer.status).toBe(302);
  expect(answer.headers.location).toContain(`${WEB}${BASE}/app/sign-in?`);
});

test('the gateway finds api again after it has a new address', async () => {
  const docker = (...args: string[]) =>
    execFileSync('docker', args, { encoding: 'utf8' }).trim();
  const inspect = (service: string, format: string) =>
    docker(
      'inspect',
      compose(['ps', '--quiet', service]).trim(),
      '--format',
      format,
    );
  const address = () =>
    inspect('api', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}');
  const gateway = () => inspect('gateway', '{{.Id}} {{.State.StartedAt}}');
  const holders: string[] = [];
  const before = { address: address(), gateway: gateway() };

  compose(['rm', '--stop', '--force', 'api']);
  try {
    // While api is down: a sign-in code in a URL stays out of the log.
    const callback = `${BASE}/api/auth/callback/oidc?code=secret-code`;
    expect((await send(callback)).status).toBeGreaterThanOrEqual(502);
    expect(compose(['logs', 'gateway'])).not.toContain('secret-code');

    // Docker may give another free address first. Fill the network until the old one is taken.
    let taken = '';
    while (taken !== before.address && holders.length < 20) {
      const id = docker(
        'run',
        '--detach',
        '--network',
        'rnb-e2e_default',
        '--entrypoint',
        'sleep',
        'rnb-e2e-web:local',
        '600',
      );
      holders.push(id);
      taken = docker(
        'inspect',
        id,
        '--format',
        '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',
      );
    }
    compose(['up', '--detach', '--no-deps', '--no-build', '--wait', 'api']);
    expect(address()).not.toBe(before.address);
    await expect
      .poll(async () => (await send(`${BASE}/api/v1/me`)).status, {
        timeout: 30_000,
      })
      .toBe(401);
    expect(gateway()).toBe(before.gateway);
  } finally {
    if (holders.length) docker('rm', '--force', ...holders);
  }
});

test.describe('two products behind one front proxy', () => {
  test.skip(!BASE, 'needs two stacks: pnpm test:e2e:base-path');

  const products = [
    { prefix: BASE, gateway: GATEWAY, other: SHOP, run: compose },
    { prefix: SHOP, gateway: SHOP_GATEWAY, other: BASE, run: shop },
  ];

  test('both run at the same time, each with its own names and ports', async () => {
    const images: string[] = [];
    for (const { prefix, gateway, run } of products) {
      for (const at of [WEB, gateway]) {
        const app = await send(`${prefix}/app/`, { at });
        expect(app.status, at + prefix).toBe(200);
        const me = await send(`${prefix}/api/v1/me`, { at });
        expect(me.status, at + prefix).toBe(401);
      }
      images.push(
        execFileSync(
          'docker',
          [
            'inspect',
            run(['ps', '--quiet', 'api']).trim(),
            '--format',
            '{{.Config.Image}}',
          ],
          { encoding: 'utf8' },
        ).trim(),
      );
    }
    expect(images).toEqual([
      'rnb-e2e-server:local',
      'rnb-e2e-shop-server:local',
    ]);
    for (const port of [9190, 9191]) {
      const provider = `http://localhost:${port}/default`;
      const answer = await fetch(
        `${provider}/.well-known/openid-configuration`,
      );
      expect(await answer.json()).toMatchObject({ issuer: provider });
    }
  });

  test('neither gateway serves internal routes or the other product', async () => {
    for (const { prefix, gateway, other } of products) {
      for (const path of ['', prefix].map(
        (start) => `${start}/internal/api-keys/verify`,
      ))
        expectGateway404(await verify(path, gateway), gateway + path);
      const path = `${other}/api/v1/me`;
      expectGateway404(await send(path, { at: gateway }), gateway + path);
    }
  });

  test('the front proxy answers the metadata of both', async () => {
    for (const { prefix } of products) {
      for (const [path, expected] of [
        [
          `/.well-known/oauth-authorization-server${prefix}/api/auth`,
          { issuer: `${WEB}${prefix}/api/auth` },
        ],
        [
          `/.well-known/oauth-protected-resource${prefix}/mcp`,
          { resource: `${WEB}${prefix}/mcp` },
        ],
      ] as const) {
        const answer = await send(path, { at: WEB });
        expect(answer.status, path).toBe(200);
        expect(JSON.parse(answer.body)).toMatchObject(expected);
      }
    }
  });

  // Sign-in allows 3 requests in 10 s for one client address.
  const LIMITED = [401, 401, 401, 429];
  const signIn = (prefix: string) => ({
    path: `${prefix}/api/auth/sign-in/email`,
    init: {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: WEB },
      body: JSON.stringify({
        email: 'nobody@example.test',
        password: 'wrong password',
      }),
    },
  });
  const forged = (n: number) => ({ 'x-forwarded-for': `198.51.100.${n}` });
  const FRONT_INSIDE = 'http://rnb-e2e-front:8080';

  test('two clients behind the front proxy have their own count', () => {
    const { path, init } = signIn(BASE);
    const from = (service: string, count: number) =>
      sendFrom(compose, service, FRONT_INSIDE + path, times(count), init);
    const a = from('events', 4);
    const b = from('mcp', 1);

    expect(b.address).not.toBe(a.address);
    expect(a.statuses).toEqual(LIMITED);
    expect(b.statuses).toEqual([401]);
  });

  test('a forged address does not pass the front proxy', () => {
    const { path, init } = signIn(SHOP);
    const c = sendFrom(
      shop,
      'events',
      FRONT_INSIDE + path,
      times(4, forged),
      init,
    );
    expect(c.statuses).toEqual(LIMITED);
  });

  test('from the trusted proxy, only the last address counts', () => {
    const docker = (...args: string[]) =>
      execFileSync('docker', args, { encoding: 'utf8' }).trim();
    const address = docker(
      'inspect',
      'rnb-e2e-front',
      '--format',
      '{{(index .NetworkSettings.Networks "rnb-e2e_default").IPAddress}}',
    );
    const { path, init } = signIn(BASE);
    const statuses = times(4, (n) => ({
      'x-forwarded-for': `203.0.113.${n}, ${address}`,
    })).map((headers) =>
      Number(
        docker(
          'exec',
          'rnb-e2e-front',
          'curl',
          '--silent',
          '--output',
          '/dev/null',
          '--write-out',
          '%{http_code}',
          ...Object.entries({ ...init.headers, ...headers }).flatMap(
            ([name, value]) => ['--header', `${name}: ${value}`],
          ),
          '--data',
          init.body,
          `http://rnb-e2e-gateway-1:8080${path}`,
        ),
      ),
    );
    expect(statuses).toEqual(LIMITED);
  });

  test('from any other container, the header is ignored', () => {
    const { path, init } = signIn(BASE);
    const e = sendFrom(
      compose,
      'api',
      `http://gateway:8080${path}`,
      times(4, forged),
      init,
    );
    expect(e.statuses).toEqual(LIMITED);
  });
});
