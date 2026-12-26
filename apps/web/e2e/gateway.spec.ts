// What only the gateway can show: one port in front of web, api and mcp.
import { expect, test } from '@playwright/test';
import { compose } from './compose.ts';
import { BASE, COMPOSE, GATEWAY, WEB } from './env.ts';

test.skip(!COMPOSE, 'needs the compose stack: pnpm test:e2e:compose');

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
