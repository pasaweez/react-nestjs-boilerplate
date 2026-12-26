// Test helpers only. Excluded from the build.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { DynamicModule } from '@nestjs/common';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { createApp, DB } from './app.ts';
import { parseConfig } from './config.ts';
import type { Db } from './db/db.ts';

export const WEB = 'http://web.test';
export const PASSWORD = 'correct horse battery staple';

export const testEnv = {
  DATABASE_URL: 'file:./unused.db',
  // A closed port: only tests that start jobs need Redis.
  REDIS_URL: 'redis://127.0.0.1:1',
  API_URL: 'http://api.test',
  WEB_URL: WEB,
  // Better Auth requires HTTPS here, except on a loopback host.
  MCP_URL: 'http://localhost:3001',
  AUTH_SECRET: 'test-only-secret-0123456789-abcdefghij',
  AUTH_RATE_LIMIT: 'false',
  EVENTS_URL: 'http://127.0.0.1:1',
  INTERNAL_TOKEN: 'test-only-internal-token-0123456789-abc',
  // A closed port: Better Auth skips the provider when discovery fails.
  OIDC_ISSUER: 'http://127.0.0.1:1/default',
  OIDC_CLIENT_ID: 'test-client',
  OIDC_CLIENT_SECRET: 'test-client-secret',
};

/** The app on a fresh, migrated SQLite file. */
export async function startTestApp({
  env = {},
  adapter = undefined as FastifyAdapter | undefined,
  imports = [] as DynamicModule['imports'],
} = {}) {
  const root = join(import.meta.dirname, '..');
  const cache = join(root, 'node_modules/.cache');
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, 'app-test-'));
  const url = `file:${join(dir, 'test.db')}`;
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
  // Of the tasks example: each app has its own folder of files.
  process.env.ATTACHMENTS_DIR = join(dir, 'attachments');
  const config = parseConfig({ ...testEnv, ...env, DATABASE_URL: url });
  const app = await createApp(config, { adapter, imports });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return {
    app,
    url,
    db: app.get<Db>(DB),
    async close() {
      await app.close(); // closes the database
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** One browser: a cookie jar over `inject`. */
export class Client {
  readonly cookies = new Map<string, string>();
  private readonly app: NestFastifyApplication;
  constructor(app: NestFastifyApplication) {
    this.app = app;
  }

  cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async send(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    body?: object,
    headers: Record<string, string> = {},
  ) {
    const response = await this.app.inject({
      method,
      url,
      payload: body,
      headers: { origin: WEB, cookie: this.cookieHeader(), ...headers },
    });
    for (const cookie of [response.headers['set-cookie'] ?? []].flat()) {
      const pair = cookie.split(';', 1)[0];
      const at = pair.indexOf('=');
      const name = pair.slice(0, at);
      const value = pair.slice(at + 1);
      if (!value || /max-age=0/i.test(cookie)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    // Better Auth sends some errors with a JSON content type and an empty body.
    const json: unknown =
      response.body &&
      response.headers['content-type']?.toString().includes('json')
        ? response.json()
        : undefined;
    return {
      status: response.statusCode,
      body: json as Record<string, unknown> | undefined,
      headers: response.headers,
    };
  }

  get = (url: string) => this.send('GET', url);
  post = (url: string, body: object = {}) => this.send('POST', url, body);
}

export async function signUp(
  app: NestFastifyApplication,
  email: string,
  basePath = '',
) {
  const client = new Client(app);
  const response = await client.post(`${basePath}/api/auth/sign-up/email`, {
    email,
    password: PASSWORD,
    name: 'Test',
  });
  if (response.status !== 200) throw new Error(`sign-up ${response.status}`);
  return client;
}
