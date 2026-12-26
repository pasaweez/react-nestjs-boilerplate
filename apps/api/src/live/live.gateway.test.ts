import { io, type Socket } from 'socket.io-client';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { z } from 'zod';
import { AUTH, type Auth } from '../auth/auth.ts';
import { signUp, startTestApp, WEB, type Client } from '../testing.ts';
import { LiveGateway } from './live.gateway.ts';

const catalog = {
  ping: { summary: 'Test', data: z.object({ n: z.number() }) },
};
let test: Awaited<ReturnType<typeof startTestApp>>;
let url: string;
const sockets: Socket[] = [];
beforeAll(async () => {
  test = await startTestApp();
  await test.app.listen(0, '127.0.0.1');
  url = await test.app.getUrl();
}, 60_000);
afterEach(() => {
  for (const socket of sockets.splice(0)) socket.disconnect();
});
// An open socket must not keep the app from closing.
afterAll(async () => {
  const last = await signUp(test.app, 'last@example.test');
  await expect(connect({ cookie: last.cookieHeader() })).resolves.toBeDefined();
  await test.close();
}, 5_000);

/** Resolves with the connected socket, rejects with the refusal. */
const connect = (
  headers: Record<string, string>,
  transports = ['websocket'],
  reconnection = false,
) =>
  new Promise<Socket>((resolve, reject) => {
    const socket = io(url, {
      forceNew: true,
      reconnection,
      transports,
      extraHeaders: { origin: WEB, ...headers },
    });
    sockets.push(socket);
    socket.on('connect', () => resolve(socket));
    if (!reconnection) socket.on('connect_error', reject);
  });
const open = async (user: Client) => {
  const socket = await connect({ cookie: user.cookieHeader() });
  const got: unknown[] = [];
  socket.on('ping', (data) => got.push(data));
  return { socket, got };
};
const userId = async (user: Client) =>
  (await user.get('/api/v1/me')).body!.id as string;
const send = (to: string, data: object) =>
  test.app.get(LiveGateway).send(to, 'ping', data, catalog);
const quiet = () => new Promise((done) => setTimeout(done, 200));

describe('live events', () => {
  it('refuses a handshake without a session, or from another origin', async () => {
    const user = await signUp(test.app, 'handshake@example.test');
    const cookie = user.cookieHeader();
    await expect(connect({})).rejects.toThrow('unauthorized');
    await expect(connect({ authorization: 'Bearer x' })).rejects.toThrow(
      'unauthorized',
    );
    // Refused before the upgrade.
    await expect(
      connect({ cookie, origin: 'http://evil.web.test' }),
    ).rejects.toThrow('websocket error');
    await expect(connect({ cookie }, ['polling'])).rejects.toThrow();
    await expect(connect({ cookie })).resolves.toBeDefined();

    await user.post('/api/auth/sign-out');
    await expect(connect({ cookie })).rejects.toThrow('unauthorized');
  });

  it('sends to every open page of one user, and to nobody else', async () => {
    const a = await signUp(test.app, 'a@example.test');
    const b = await signUp(test.app, 'b@example.test');
    const [first, second, other] = [
      await open(a),
      await open(a),
      await open(b),
    ];
    // Fields outside the schema do not leave the server.
    await send(await userId(a), { n: 1, secret: 'x' });
    await expect
      .poll(() => [first.got, second.got])
      .toEqual([[{ n: 1 }], [{ n: 1 }]]);
    await quiet();
    expect(other.got).toEqual([]);
  });

  it('A session that ended gets nothing, and its socket is closed', async () => {
    const user = await signUp(test.app, 'ended@example.test');
    const id = await userId(user);
    const { socket, got } = await open(user);
    await user.post('/api/auth/sign-out');
    await send(id, { n: 1 });
    await expect.poll(() => socket.connected).toBe(false);
    expect(got).toEqual([]);
  });

  it('A failed session check loses one event at most, not the connection', async () => {
    const user = await signUp(test.app, 'broken@example.test');
    const id = await userId(user);
    const getSession = vi.spyOn(test.app.get<Auth>(AUTH).api, 'getSession');
    const fail = () => getSession.mockRejectedValueOnce(new Error('forced'));
    fail();
    const cookie = user.cookieHeader();
    const socket = await connect({ cookie }, ['websocket'], true);
    const got: unknown[] = [];
    socket.on('ping', (data) => got.push(data));
    fail();
    await expect(send(id, { n: 1 })).resolves.toBeUndefined();
    await send(id, { n: 2 });
    await expect.poll(() => got).toEqual([{ n: 2 }]);
    getSession.mockRestore();
  });

  it('does not throw for an unknown event or bad data', async () => {
    await expect(send('nobody', { n: 'x' })).resolves.toBeUndefined();
    await expect(
      test.app.get(LiveGateway).send('nobody', 'nope', {}, catalog),
    ).resolves.toBeUndefined();
  });
});

describe('live events under BASE_PATH', () => {
  let shop: Awaited<ReturnType<typeof startTestApp>>;
  beforeAll(async () => {
    shop = await startTestApp({ env: { BASE_PATH: '/shop' } });
    await shop.app.listen(0, '127.0.0.1');
  }, 60_000);
  afterAll(() => shop.close());

  it('listens on B/socket.io only, with the same checks', async () => {
    const user = await signUp(shop.app, 'shop@example.test', '/shop');
    const at = async (path: string, headers: Record<string, string>) => {
      const socket = io(await shop.app.getUrl(), {
        path,
        forceNew: true,
        reconnection: false,
        transports: ['websocket'],
        extraHeaders: { origin: WEB, ...headers },
      });
      sockets.push(socket);
      return new Promise<Socket>((resolve, reject) => {
        socket.on('connect', () => resolve(socket));
        socket.on('connect_error', reject);
      });
    };
    const cookie = user.cookieHeader();

    const socket = await at('/shop/socket.io', { cookie });
    const got: unknown[] = [];
    socket.on('ping', (data) => got.push(data));
    const me = await user.get('/shop/api/v1/me');
    await shop.app
      .get(LiveGateway)
      .send(me.body!.id as string, 'ping', { n: 1 }, catalog);
    await expect.poll(() => got).toEqual([{ n: 1 }]);

    await expect(at('/socket.io', { cookie })).rejects.toThrow();
    await expect(at('/shop/socket.io', {})).rejects.toThrow('unauthorized');
    await expect(
      at('/shop/socket.io', { cookie, origin: 'http://evil.web.test' }),
    ).rejects.toThrow('websocket error');
  });
});
