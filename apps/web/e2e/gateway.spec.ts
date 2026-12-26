// What only the gateway can show: one port in front of web, api and mcp.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { request as httpRequest, type IncomingHttpHeaders } from 'node:http';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { compose, ROOT } from './compose.ts';
import { BASE, COMPOSE, GATEWAY, PASSWORD, WEB } from './env.ts';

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
    method = 'GET',
    headers = {},
    body,
  }: {
    method?: string;
    headers?: Record<string, string>;
    body?: object;
  } = {},
) =>
  new Promise<Answer>((resolve, reject) => {
    const { hostname, port } = new URL(GATEWAY);
    const request = httpRequest(
      {
        hostname,
        port,
        path,
        method,
        headers: body
          ? { 'content-type': 'application/json', ...headers }
          : headers,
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
const verify = (path: string) => {
  const { INTERNAL_TOKEN } = parseEnv(
    readFileSync(join(ROOT, '.env.example'), 'utf8'),
  );
  return send(path, {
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

/** A new account on the stack: the `Cookie` header of its session. */
async function newSession() {
  const answer = await send(`${BASE}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { origin: WEB },
    body: {
      name: 'Test',
      email: `gateway-${randomUUID()}@example.test`,
      password: PASSWORD,
    },
  });
  expect(answer.status, answer.body).toBe(200);
  return answer.headers['set-cookie']!.map((c) => c.split(';')[0]).join('; ');
}

test('the public paths answer on the one port', async ({ request }) => {
  const get = (path: string) =>
    request.get(`${GATEWAY}${path}`, { maxRedirects: 0 });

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
    headers: { origin: WEB, cookie: await newSession() },
    body: { name: 'e2e gateway' },
  });
  expect(created.status, created.body).toBe(200);
  const { key } = JSON.parse(created.body) as { key: string };
  const initialize = (headers: Record<string, string> = {}) =>
    send(`${BASE}/mcp`, {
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
    const url = `${GATEWAY.replace('http', 'ws')}${BASE}/socket.io/?EIO=4&transport=websocket`;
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
  const cookie = await newSession();
  expect(await joins(cookie, WEB)).toBe(true);
  expect(await joins(cookie, 'http://evil.example')).toBe(false);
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
