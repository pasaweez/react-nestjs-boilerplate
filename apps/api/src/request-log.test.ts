import { createServer } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest';
import { Client, signUp, startTestApp } from './testing.ts';

const events = createServer(); // each test adds its own answer
const seen: { id: unknown; method?: string }[] = [];
let test: Awaited<ReturnType<typeof startTestApp>>;
let out: string[];

beforeAll(async () => {
  await new Promise<void>((done) => events.listen(0, '127.0.0.1', done));
  events.on('request', (req, res) => {
    seen.push({ id: req.headers['x-request-id'], method: req.method });
    if (req.method === 'POST') return; // never answers
    res.writeHead(200, { 'content-type': 'application/json' }).end('[]');
  });
  const { port } = events.address() as AddressInfo;
  test = await startTestApp({
    env: { EVENTS_URL: `http://127.0.0.1:${port}` },
  });
  await test.app.listen(0, '127.0.0.1');
}, 60_000);
afterAll(async () => {
  events.closeAllConnections();
  events.close();
  await test.close();
});
beforeEach(() => {
  out = [];
  seen.length = 0;
  vi.spyOn(console, 'log').mockImplementation((line: string) => {
    out.push(line);
  });
});
afterEach(() => vi.restoreAllMocks());

const lines = () => out.map((l) => JSON.parse(l) as Record<string, unknown>);

it('writes one line with the id of the response, and ignores the id of the caller', async () => {
  const client = new Client(test.app);
  const mine = '00000000-0000-4000-8000-000000000000';
  const response = await client.send('GET', '/api/v1/me', undefined, {
    'x-request-id': mine,
  });
  await vi.waitFor(() => expect(out).toHaveLength(1));
  expect(response.headers['x-request-id']).not.toBe(mine);
  expect(lines()[0]).toMatchObject({
    requestId: response.headers['x-request-id'],
    method: 'GET',
    path: '/api/v1/me',
    status: 401,
  });
  await client.get('/nope');
  await vi.waitFor(() => expect(lines()[1]).toMatchObject({ status: 404 }));
});

it('keeps secrets out: query, cookie, authorization and body', async () => {
  const client = new Client(test.app);
  const headers = {
    cookie: 'session=SECRET',
    authorization: 'Bearer SECRET',
    'user-agent': 'SECRET',
  };
  await client.send(
    'GET',
    '/api/auth/callback/x?code=SECRET',
    undefined,
    headers,
  );
  await client.send('GET', '/nope?code=SECRET', undefined, headers);
  await client.send(
    'POST',
    '/api/auth/sign-in/email',
    { password: 'SECRET' },
    headers,
  );
  await vi.waitFor(() => expect(out).toHaveLength(3));
  expect(out.join()).not.toContain('SECRET');
});

it('is quiet for a health check that passes', async () => {
  const client = new Client(test.app);
  await client.get('/health');
  await client.get('/nope');
  await vi.waitFor(() => expect(out).toHaveLength(1));
  expect(lines()[0].path).toBe('/nope');
});

it('sends the id to events, also for a request with a body, and logs a client that leaves', async () => {
  const client = await signUp(test.app, 'log@example.test');
  const listed = await client.get('/api/v1/webhook-endpoints');
  expect(seen).toEqual([{ id: listed.headers['x-request-id'], method: 'GET' }]);

  const body = JSON.stringify({
    url: 'https://93.184.216.34/x',
    eventTypes: [],
  });
  const { port } = test.app.getHttpServer().address() as AddressInfo;
  const socket = connect(port, '127.0.0.1');
  socket.write(
    `POST /api/v1/webhook-endpoints HTTP/1.1\r\nHost: api.test\r\nCookie: ${client.cookieHeader()}\r\n` +
      `Content-Type: application/json\r\nContent-Length: ${body.length}\r\n\r\n${body}`,
  );
  await vi.waitFor(() => expect(seen).toHaveLength(2));
  socket.destroy();
  await vi.waitFor(() =>
    expect(lines().at(-1)).toMatchObject({
      requestId: seen[1].id,
      method: 'POST',
      path: '/api/v1/webhook-endpoints',
      status: null,
      aborted: true,
    }),
  );
});
