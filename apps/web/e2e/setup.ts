// Builds web, migrates a temp SQLite file, then starts api, events and the web preview. Docker
// runs MongoDB (and the Redis that helper brings) for the webhooks page. No events worker: a test
// delivery stays pending.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import startMongo, { MONGO_URL } from '../../../scripts/test/cross/mongo.ts';
import {
  API,
  API_PORT,
  BASE,
  EVENTS_PORT,
  noEvents,
  OIDC_PORT,
  WEB,
} from './env.ts';

const web = join(import.meta.dirname, '..');
const api = join(web, '../api');
const events = join(web, '../events');

async function ready(
  url: string,
  child: ChildProcess,
  headers: Record<string, string> = {},
) {
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) break;
    try {
      if ((await fetch(url, { headers })).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error(`No answer from ${url}. Is the port taken?`);
}

function dockerRuns() {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export default async function setup() {
  // In CI a missing Docker must fail, not skip: `startMongo` throws.
  if (!process.env.CI && !dockerRuns()) {
    process.env.E2E_NO_EVENTS = '1';
    console.warn('Docker is not running: the webhook tests are skipped.');
  }
  const dir = mkdtempSync(join(tmpdir(), 'web-e2e-'));
  const env = {
    ...process.env,
    DATABASE_URL: `file:${join(dir, 'e2e.db')}`,
    ATTACHMENTS_DIR: join(dir, 'attachments'),
    REDIS_URL: 'redis://127.0.0.1:1',
    HOST: 'localhost',
    PORT: `${API_PORT}`,
    // Both, also when empty, so a local .env cannot change the run.
    BASE_PATH: BASE,
    VITE_BASE_PATH: BASE,
    API_URL: API,
    WEB_URL: WEB,
    MCP_URL: 'http://localhost:3001',
    AUTH_SECRET: 'e2e-only-secret-0123456789-abcdefghij',
    AUTH_RATE_LIMIT: 'false',
    EVENTS_URL: `http://127.0.0.1:${EVENTS_PORT}`,
    EVENTS_PORT: `${EVENTS_PORT}`,
    EVENTS_DATABASE_URL: MONGO_URL,
    INTERNAL_TOKEN: 'e2e-only-internal-token-0123456789-abc',
    OIDC_ISSUER: `http://localhost:${OIDC_PORT}`,
    OIDC_CLIENT_ID: 'e2e',
    OIDC_CLIENT_SECRET: 'e2e-secret',
    VITE_API_URL: API,
  };
  // The tests read DATABASE_URL and friends to seed an MCP client.
  Object.assign(process.env, env);

  // Discovery only: enough to show that the OIDC button leaves for the provider.
  const issuer = env.OIDC_ISSUER;
  const oidc = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(
      req.url?.startsWith('/.well-known/')
        ? JSON.stringify({
            issuer,
            authorization_endpoint: `${issuer}/authorize`,
            token_endpoint: `${issuer}/token`,
            userinfo_endpoint: `${issuer}/userinfo`,
            jwks_uri: `${issuer}/jwks`,
          })
        : '{}',
    );
  });
  await new Promise<void>((done) => oidc.listen(OIDC_PORT, done));

  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: api,
    env,
    stdio: 'pipe',
  });
  const stopMongo = noEvents() ? () => {} : await startMongo();
  // Never into dist/: this bundle points at the test api.
  const out = join(dir, 'web');
  execFileSync('pnpm', ['exec', 'vite', 'build', '--outDir', out], {
    cwd: web,
    env,
    stdio: 'pipe',
  });
  const servers = [
    spawn(process.execPath, ['dist/main.js'], {
      cwd: api,
      env,
      // api logs that Redis is down: expected here.
      stdio: 'ignore',
    }),
    spawn(
      process.execPath,
      [
        join(web, 'node_modules/vite/bin/vite.js'),
        'preview',
        '--port',
        '5273',
        '--outDir',
        out,
      ],
      { cwd: web, env, stdio: ['ignore', 'ignore', 'inherit'] },
    ),
  ];
  if (!noEvents())
    servers.push(
      spawn(process.execPath, ['dist/main.js'], {
        cwd: events,
        env,
        stdio: ['ignore', 'ignore', 'inherit'],
      }),
    );
  const stop = () => {
    for (const server of servers) server.kill('SIGKILL');
    oidc.close();
    stopMongo();
    rmSync(dir, { recursive: true, force: true });
  };
  try {
    await ready(`${API}/health`, servers[0]);
    await ready(WEB, servers[1]);
    if (servers[2])
      await ready(`http://127.0.0.1:${EVENTS_PORT}/health`, servers[2], {
        'x-internal-token': env.INTERNAL_TOKEN,
      });
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}
