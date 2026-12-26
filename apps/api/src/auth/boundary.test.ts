import { Controller, Get, Module, Post } from '@nestjs/common';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { RouteOptions } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp } from '../testing.ts';

/** A route nobody marked: it must be private by default. */
@Controller('probe')
class ProbeController {
  @Get(':id')
  read() {
    return { secret: 'data' };
  }
  @Post()
  write() {
    return { secret: 'data' };
  }
}
@Module({ controllers: [ProbeController] })
class ProbeModule {}

describe.each([
  {
    basePath: '',
    publicPrefix: '/api/v1/public/',
    openRoutes: [
      '/.well-known/oauth-authorization-server/*',
      '/api/auth/*',
      '/api/docs',
      '/api/docs/openapi.json',
      '/health',
    ],
    deniedRoutes: ['GET /api/v1/me', 'GET /api/probe/:id', 'POST /api/probe'],
  },
  {
    basePath: '/shop',
    publicPrefix: '/shop/api/v1/public/',
    openRoutes: [
      '/.well-known/oauth-authorization-server/*',
      '/health',
      '/shop/api/auth/*',
      '/shop/api/docs',
      '/shop/api/docs/openapi.json',
    ],
    deniedRoutes: [
      'GET /shop/api/v1/me',
      'GET /shop/api/probe/:id',
      'POST /shop/api/probe',
    ],
  },
])('K2 default deny, BASE_PATH "$basePath"', (expected) => {
  const routes: RouteOptions[] = [];
  let test: Awaited<ReturnType<typeof startTestApp>>;
  beforeAll(async () => {
    const adapter = new FastifyAdapter();
    adapter
      .getInstance()
      .addHook('onRoute', (route) => void routes.push(route));
    test = await startTestApp({
      env: { BASE_PATH: expected.basePath },
      adapter,
      imports: [ProbeModule],
    });
  }, 60_000);
  afterAll(() => test.close());

  it('answers 401 with no data on every route that is not @Public', async () => {
    const open = new Set<string>();
    const denied = new Set<string>();
    for (const route of routes) {
      // The CORS preflight catch-all: no handler of ours, no data.
      if (route.method === 'OPTIONS' && route.url === '*') continue;
      for (const method of [route.method].flat()) {
        // inject() knows only the common methods; the guard does not look at the method.
        if (!/^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/.test(method))
          continue;
        const response = await test.app.inject({
          method: method as 'GET',
          url: route.url.replace(/:\w+|\*/g, 'x'),
        });
        if (response.statusCode !== 401) {
          open.add(route.url);
          continue;
        }
        denied.add(`${method} ${route.url}`);
        if (method !== 'HEAD') {
          expect(response.json()).toEqual({
            statusCode: 401,
            message: 'Unauthorized',
          });
        }
      }
    }
    // The only @Public routes. A new one must be added here on purpose, or say so in its path.
    expect(
      [...open].filter((url) => !url.startsWith(expected.publicPrefix)).sort(),
    ).toEqual(expected.openRoutes);
    expect([...denied]).toEqual(expect.arrayContaining(expected.deniedRoutes));
  });
});
