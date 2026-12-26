import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client, startTestApp } from '../testing.ts';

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
    const response = await new Client(shop.app).post(
      '/shop/api/auth/sign-in/email',
      { email: 'nobody@example.test', password: 'wrong password!' },
    );
    statuses.push(response.status);
  }
  await shop.close();
  expect(statuses).toEqual([401, 401, 401, 429]);
}, 60_000);
