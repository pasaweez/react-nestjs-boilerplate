import { FastifyAdapter } from '@nestjs/platform-fastify';
import { asyncApiDocument } from '@repo/schemas';
import type { RouteOptions } from 'fastify';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';
import { parseConfig } from '../config.ts';
import { startTestApp, testEnv } from '../testing.ts';
import { buildSpecs } from './build-specs.ts';

const root = join(import.meta.dirname, '../..');
const dir = mkdtempSync(join(tmpdir(), 'spec-test-'));
/** The parts of openapi.json that these tests read or change. */
interface Operation {
  operationId?: string;
  responses: Record<
    string,
    {
      content: Record<
        string,
        { schema: { properties: Record<string, unknown> } }
      >;
    }
  >;
}
interface Spec {
  paths: Record<string, Record<string, Operation>>;
}
const committed = () =>
  JSON.parse(readFileSync(join(root, 'openapi.json'), 'utf8')) as Spec;

/** `spec:check` as CI runs it: the built CLI. */
const check = (args: string[] = []) =>
  spawnSync(process.execPath, ['dist/spec.js', '--check', ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: 10_000,
  });

const spectral = (...files: string[]) =>
  spawnSync(
    'pnpm',
    [
      'exec',
      'spectral',
      'lint',
      ...files,
      '-r',
      '.spectral.yaml',
      '--fail-severity=hint',
    ],
    { cwd: root, encoding: 'utf8' },
  );

beforeAll(() => {
  execFileSync('pnpm', ['exec', 'tsc', '-p', 'tsconfig.build.json'], {
    cwd: root,
    stdio: 'pipe',
  });
}, 60_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('K5 API docs', () => {
  it('spec:check passes on the committed files', () => {
    // The CLI's own fake config has a dead Redis and a database path that cannot be created.
    const result = check();
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  }, 20_000);

  it('spec:check fails and prints the changed path after a field rename', () => {
    const stale = join(dir, 'stale');
    mkdirSync(stale);
    cpSync(join(root, 'asyncapi.yaml'), join(stale, 'asyncapi.yaml'));
    const document = committed();
    const { properties } =
      document.paths['/api/v1/me'].get.responses['200'].content['application/json']
        .schema;
    properties.mail = properties.email;
    delete properties.email;
    writeFileSync(join(stale, 'openapi.json'), JSON.stringify(document));

    const result = check(['--dir', stale]);
    expect(result.status).toBe(1);
    const path =
      'paths./api/v1/me.get.responses.200.content.application/json.schema.properties';
    expect(result.stderr).toContain(`${path}.mail`);
    expect(result.stderr).toContain(`${path}.email`);
    expect(result.stderr).not.toContain('asyncapi.yaml');
  }, 20_000);

  it('builds both documents with no Redis connection and no database file', async () => {
    let connections = 0;
    const redis = createServer((socket) => {
      connections++;
      socket.destroy();
    });
    await new Promise<void>((done) => redis.listen(0, '127.0.0.1', done));
    const database = join(dir, 'untouched.db');
    await buildSpecs(
      parseConfig({
        ...testEnv,
        DATABASE_URL: `file:${database}`,
        REDIS_URL: `redis://127.0.0.1:${(redis.address() as AddressInfo).port}`,
      }),
    );
    await new Promise((done) => setTimeout(done, 300));
    redis.close();
    expect(connections).toBe(0);
    expect(existsSync(database)).toBe(false);
  }, 20_000);

  it('builds the committed documents, with no BASE_PATH in them', async () => {
    const built = await buildSpecs(
      parseConfig({ ...testEnv, BASE_PATH: '/shop' }),
    );
    expect(built['openapi.json']).toEqual(committed());
    expect(built['asyncapi.yaml']).toEqual(
      parse(readFileSync(join(root, 'asyncapi.yaml'), 'utf8')),
    );
    expect(JSON.stringify(built)).not.toContain('shop');
    const { paths } = built['openapi.json'] as Spec;
    for (const path of Object.keys(paths))
      if (path !== '/health') expect(path).toMatch(/^\/api\/v1\//);
  }, 20_000);

  it('Spectral reports nothing, also with a socket event', () => {
    const probe = join(dir, 'probe.json');
    writeFileSync(
      probe,
      JSON.stringify(
        asyncApiDocument({
          'thing.changed': {
            summary: 'A thing changed.',
            data: z.object({ id: z.string() }),
          },
        }),
      ),
    );
    const result = spectral('openapi.json', 'asyncapi.yaml', probe);
    expect(result.stdout).toContain('No results');
    expect(result.status).toBe(0);
  }, 60_000);

  it('Spectral does apply both rulesets', () => {
    // Negative control: each file breaks one rule of its own format.
    const openapi = committed();
    delete openapi.paths['/api/v1/me'].get.operationId;
    const asyncapi = asyncApiDocument() as { info: object };
    asyncapi.info = { title: 'x', version: '1' };
    writeFileSync(join(dir, 'bad-openapi.json'), JSON.stringify(openapi));
    writeFileSync(join(dir, 'bad-asyncapi.json'), JSON.stringify(asyncapi));
    const result = spectral(
      join(dir, 'bad-openapi.json'),
      join(dir, 'bad-asyncapi.json'),
    );
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain('operation-operationId');
    expect(result.stdout).toContain('asyncapi-info-description');
  }, 60_000);

  it('documents every live route and serves the docs page without a session', async () => {
    const routes: RouteOptions[] = [];
    const adapter = new FastifyAdapter();
    adapter
      .getInstance()
      .addHook('onRoute', (route) => void routes.push(route));
    const test = await startTestApp({ adapter });
    try {
      const live = routes.flatMap((route) =>
        [route.method]
          .flat()
          // HEAD mirrors GET; `OPTIONS *` is the CORS preflight.
          .filter(
            (method) =>
              method !== 'HEAD' && !(method === 'OPTIONS' && route.url === '*'),
          )
          .map(
            (method) =>
              `${method.toLowerCase()} ${route.url.replace(/:(\w+)/g, '{$1}')}`,
          ),
      );
      const hidden = /^\S+ \/(internal|api\/auth|api\/docs|\.well-known)(\/|$)/;
      const documented = Object.entries(committed().paths).flatMap(([path, item]) =>
        Object.keys(item).map((method) => `${method} ${path}`),
      );
      expect(documented.sort()).toEqual(
        live.filter((route) => !hidden.test(route)).sort(),
      );

      const page = await test.app.inject({ url: '/api/docs' });
      expect(page.statusCode).toBe(200);
      expect(page.headers['content-type']).toContain('text/html');
      expect(page.body).toContain('data-url="/api/docs/openapi.json"');
      expect(page.body).toMatch(/api-reference@\d+\.\d+\.\d+\/.*integrity="sha384-/);
      const document = await test.app.inject({ url: '/api/docs/openapi.json' });
      expect(document.json()).toEqual(committed());
    } finally {
      await test.close();
    }
  }, 60_000);
});
