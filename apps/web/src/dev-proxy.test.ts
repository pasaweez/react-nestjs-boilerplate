// The Vite dev server serves the same public paths as a deployment.
import {
  createServer as createHttpServer,
  request,
  type IncomingMessage,
} from 'node:http';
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
  // As in `.env`. Compose sets VITE_BASE_PATH.
  vi.stubEnv('BASE_PATH', basePath);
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

/** Listens where api or mcp would, and notes what reaches it. */
async function stub() {
  const seen: { path?: string; host?: string; origin?: string }[] = [];
  const note = ({ url, headers }: IncomingMessage) =>
    seen.push({ path: url, host: headers.host, origin: headers.origin });
  const server = createHttpServer((req, res) => {
    note(req);
    res.end('stub');
  });
  server.on('upgrade', (req, socket) => {
    note(req);
    socket.end(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n',
    );
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  closers.push(() => {
    server.closeAllConnections();
    server.close();
  });
  return { seen, port: String((server.address() as AddressInfo).port) };
}

/** Resolves with the status of the answer to a WebSocket handshake. */
const upgrade = (url: string) =>
  new Promise<number>((done, fail) => {
    request(url, {
      headers: {
        connection: 'Upgrade',
        upgrade: 'websocket',
        origin: 'http://web.test',
      },
    })
      .on('upgrade', (response, socket) => {
        socket.destroy();
        done(response.statusCode!);
      })
      .on('response', (response) => done(response.statusCode!))
      .on('error', fail)
      .end();
  });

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

  it('sends the public paths on to api and mcp', async () => {
    const api = await stub();
    const mcp = await stub();
    vi.stubEnv('PORT', api.port);
    vi.stubEnv('MCP_PORT', mcp.port);
    vi.stubEnv('MCP_URL', 'http://mcp.test:4000');
    const url = await dev('/demo');
    const paths = {
      api: [
        '/demo/api/v1/me',
        '/.well-known/oauth-authorization-server/demo/api/auth',
      ],
      mcp: ['/demo/mcp', '/.well-known/oauth-protected-resource/demo/mcp'],
    };

    for (const path of [...paths.api, ...paths.mcp])
      expect(await (await fetch(url + path)).text(), path).toBe('stub');
    expect(await upgrade(`${url}/demo/socket.io/`)).toBe(101);

    expect(api.seen.map(({ path }) => path)).toEqual([
      ...paths.api,
      '/demo/socket.io/',
    ]);
    // api checks the Origin of a socket, so it arrives as the browser sent it.
    expect(api.seen.at(-1)!.origin).toBe('http://web.test');
    expect(mcp.seen.map(({ path }) => path)).toEqual(paths.mcp);
    // mcp answers 403 to any other Host.
    expect(mcp.seen.map(({ host }) => host)).toEqual([
      'mcp.test:4000',
      'mcp.test:4000',
    ]);
  });
});
