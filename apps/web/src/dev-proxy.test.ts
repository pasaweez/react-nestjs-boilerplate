// `pnpm dev` serves the same public paths as a deployment.
import { createServer as createHttpServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createServer } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';

const closers: (() => unknown)[] = [];
afterEach(async () => {
  for (const close of closers.splice(0)) await close();
  vi.unstubAllEnvs();
});

async function freePort() {
  const probe = createHttpServer();
  await new Promise<void>((done) => probe.listen(0, '127.0.0.1', done));
  const { port } = probe.address() as AddressInfo;
  await new Promise((done) => probe.close(done));
  return port;
}

async function dev(basePath: string) {
  vi.stubEnv('VITE_BASE_PATH', basePath);
  const port = await freePort();
  const server = await createServer({
    root: `${import.meta.dirname}/..`,
    configFile: `${import.meta.dirname}/../vite.config.ts`,
    logLevel: 'silent',
    optimizeDeps: { noDiscovery: true },
    server: { port, host: '127.0.0.1' },
  });
  await server.listen();
  closers.push(() => server.close());
  return `http://127.0.0.1:${port}`;
}

describe('the dev server', { timeout: 60_000 }, () => {
  it.each([
    ['/demo', '/demo/app/examples/tasks'],
    ['', '/app/'],
  ])('serves the app with BASE_PATH "%s"', async (basePath, path) => {
    const url = await dev(basePath);
    const page = await fetch(url + path, { headers: { accept: 'text/html' } });
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('<div id="root">');
  });
});
