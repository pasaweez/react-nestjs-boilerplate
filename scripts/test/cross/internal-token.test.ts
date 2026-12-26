import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { RouteOptions } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signUp } from '../../../apps/api/src/testing.ts';
import { startStack, TOKEN } from './harness.ts';

const routes: { method: 'GET'; url: string }[] = [];
let stack: Awaited<ReturnType<typeof startStack>>;
beforeAll(async () => {
  const adapter = new FastifyAdapter();
  adapter.getInstance().addHook('onRoute', (route: RouteOptions) => {
    for (const method of [route.method].flat()) {
      // inject() knows only the common methods; the guard does not look at the method.
      if (/^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/.test(method))
        routes.push({
          method: method as 'GET',
          url: route.url.replace(/:\w+|\*/g, 'x'),
        });
    }
  });
  stack = await startStack(adapter);
}, 60_000);
afterAll(() => stack.close());

describe('K2 events needs the internal token', () => {
  it('answers 401 on every route: no token, a wrong token, or an api session cookie', async () => {
    const browser = await signUp(stack.api, 'k2@example.test');
    expect((await browser.get('/api/v1/me')).status).toBe(200); // the cookie is valid
    expect(routes.map((r) => `${r.method} ${r.url}`)).toEqual(
      expect.arrayContaining([
        'GET /health',
        'POST /owners/x/webhook-endpoints',
        'GET /owners/x/webhook-endpoints',
        'GET /owners/x/webhook-endpoints/x',
        'DELETE /owners/x/webhook-endpoints/x',
        'POST /owners/x/webhook-endpoints/x/test',
      ]),
    );
    const attempts: Record<string, string>[] = [
      {},
      { 'x-internal-token': 'wrong' },
      { 'x-internal-token': 'x'.repeat(TOKEN.length) },
      { 'x-internal-token': `${TOKEN} ` + 'x' },
      { authorization: `Bearer ${TOKEN}` },
      { cookie: browser.cookieHeader() },
    ];
    for (const route of routes) {
      for (const headers of attempts) {
        const response = await stack.events.inject({ ...route, headers });
        expect(response.statusCode, `${route.method} ${route.url}`).toBe(401);
      }
    }
    // Control: the right token passes.
    const response = await stack.events.inject({
      url: '/health',
      headers: { 'x-internal-token': TOKEN },
    });
    expect(response.statusCode).toBe(200);
  });
});
