import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client, startTestApp, WEB } from '../testing.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp({ env: { AUTH_RATE_LIMIT: 'true' } });
}, 60_000);
afterAll(() => test.close());

it('limits sign-in by socket address, whatever client IP header is sent', async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 4; i++) {
    const response = await new Client(test.app).send(
      'POST',
      '/api/auth/sign-in/email',
      { email: 'nobody@example.test', password: 'wrong password!' },
      { 'x-client-ip': `203.0.113.${i}`, 'x-forwarded-for': `198.51.100.${i}` },
    );
    statuses.push(response.status);
  }
  expect(statuses).toEqual([401, 401, 401, 429]);
});

it('limits sign-in under BASE_PATH too', async () => {
  const shop = await startTestApp({
    env: { AUTH_RATE_LIMIT: 'true', BASE_PATH: '/shop' },
  });
  const statuses: number[] = [];
  for (let i = 0; i < 4; i++) {
    // The count lives in the process, so this test uses its own address.
    const response = await shop.app.inject({
      method: 'POST',
      url: '/shop/api/auth/sign-in/email',
      remoteAddress: '192.0.2.1',
      headers: { origin: WEB },
      payload: { email: 'nobody@example.test', password: 'wrong password!' },
    });
    statuses.push(response.statusCode);
  }
  await shop.close();
  expect(statuses).toEqual([401, 401, 401, 429]);
}, 60_000);
