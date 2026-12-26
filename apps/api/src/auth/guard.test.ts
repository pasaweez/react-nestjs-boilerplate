import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { signUp, startTestApp } from '../testing.ts';
import { AUTH, type Auth } from './auth.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
}, 60_000);
afterAll(() => test.close());

it('looks up the session on private routes only', async () => {
  const browser = await signUp(test.app, 'lookup@example.test');
  const lookup = vi.spyOn(test.app.get<Auth>(AUTH).api, 'getSession');
  expect((await browser.get('/health')).status).toBe(200);
  expect(lookup).toHaveBeenCalledTimes(0);
  expect((await browser.get('/api/v1/me')).status).toBe(200);
  expect(lookup).toHaveBeenCalledTimes(1);
});
