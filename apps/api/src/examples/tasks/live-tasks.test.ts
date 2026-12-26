import { io } from 'socket.io-client';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { signUp, startTestApp, testEnv, WEB } from '../../testing.ts';
import { remindDueTasksJob } from './task-reminders.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
  await test.app.listen(0, '127.0.0.1');
}, 60_000);
afterAll(() => test.close());

it('Changes and reminders reach the open pages of the owner only', async () => {
  const url = await test.app.getUrl();
  const page = async (email: string) => {
    const user = await signUp(test.app, email);
    const socket = io(url, {
      forceNew: true,
      transports: ['websocket'],
      extraHeaders: { origin: WEB, cookie: user.cookieHeader() },
    });
    const got: unknown[][] = [];
    socket.onAny((...event) => got.push(event));
    await new Promise<void>((done) => socket.on('connect', done));
    return { user, got, socket };
  };
  const a = await page('a@example.test');
  const b = await page('b@example.test');
  const next = async (...event: unknown[]) => {
    await expect.poll(() => a.got).toEqual([event]);
    a.got.length = 0;
  };

  const dueAt = new Date(Date.now() + 30 * 60_000).toISOString();
  const { body } = await a.user.post('/api/v1/tasks', { title: 'x', dueAt });
  const taskId = body!.id as string;
  await next('task.changed', { taskId });

  await remindDueTasksJob.run({
    get: test.app.get.bind(test.app),
    queue: () => {
      throw new Error('not used');
    },
  });
  await next('task.reminder', { taskId, dueAt });

  await a.user.send('PATCH', `/api/v1/tasks/${taskId}`, { title: 'y' });
  await next('task.changed', { taskId });

  // The route that the MCP tools use.
  await test.app.inject({
    method: 'POST',
    url: '/internal/tasks/complete',
    headers: { 'x-internal-token': testEnv.INTERNAL_TOKEN },
    payload: { userId: body!.ownerId, input: { taskId } },
  });
  await next('task.changed', { taskId });

  // 404: no event.
  await b.user.send('PATCH', `/api/v1/tasks/${taskId}`, { title: 'z' });
  await b.user.send('DELETE', `/api/v1/tasks/${taskId}`);
  await a.user.send('DELETE', `/api/v1/tasks/${taskId}`);
  await next('task.changed', { taskId });
  await new Promise((done) => setTimeout(done, 200));
  expect([a.got, b.got]).toEqual([[], []]);
  a.socket.disconnect();
  b.socket.disconnect();
}, 20_000);

it('Task changes reach a page under BASE_PATH', async () => {
  const shop = await startTestApp({ env: { BASE_PATH: '/shop' } });
  await shop.app.listen(0, '127.0.0.1');
  const user = await signUp(shop.app, 'shop@example.test', '/shop');
  const socket = io(await shop.app.getUrl(), {
    path: '/shop/socket.io',
    forceNew: true,
    reconnection: false,
    transports: ['websocket'],
    extraHeaders: { origin: WEB, cookie: user.cookieHeader() },
  });
  try {
    const got: unknown[][] = [];
    socket.onAny((...event) => got.push(event));
    await new Promise<void>((done, fail) => {
      socket.on('connect', done);
      socket.on('connect_error', fail);
    });
    const { body } = await user.post('/shop/api/v1/tasks', { title: 'x' });
    await expect
      .poll(() => got)
      .toEqual([['task.changed', { taskId: body!.id }]]);
  } finally {
    socket.disconnect();
    await shop.close();
  }
}, 60_000);
