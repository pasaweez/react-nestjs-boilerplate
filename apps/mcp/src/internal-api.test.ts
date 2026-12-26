import { createServer } from 'node:http';
import { afterEach, expect, it, vi } from 'vitest';
import { createInternalApi } from './internal-api.ts';
import { listen, testConfig } from './testing.ts';

afterEach(() => vi.restoreAllMocks());

it('logs the request id of api, and never the body', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const server = createServer((_req, res) =>
    res.writeHead(200, { 'x-request-id': 'id-of-api' }).end('{}'),
  );
  const port = await listen(server);
  const call = createInternalApi(
    testConfig({ API_INTERNAL_URL: `http://127.0.0.1:${port}` }),
  );
  await call('/internal/api-keys/verify', { key: 'SECRET' });
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  await expect(call('/internal/api-keys/verify', {})).rejects.toThrow();

  const lines = log.mock.calls.map(([line]) => String(line));
  expect(lines.map((line) => JSON.parse(line) as object)).toMatchObject([
    { requestId: 'id-of-api', path: '/internal/api-keys/verify', status: 200 },
    { requestId: null, status: null },
  ]);
  expect(lines.join()).not.toContain('SECRET');
});
