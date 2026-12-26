import { afterAll, beforeAll, expect, it } from 'vitest';
import { signUp, startTestApp, WEB } from '../testing.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
}, 60_000);
afterAll(() => test.close());

it('sends a refreshed session cookie from a private route', async () => {
  const browser = await signUp(test.app, 'refresh@example.test');
  const fresh = await browser.get('/api/v1/me');
  expect(fresh.headers['set-cookie']).toBeUndefined();

  // Older than updateAge (1 day): 6 of the 7 days are left.
  const old = new Date(Date.now() + 5 * 86_400_000);
  await test.db.client.session.updateMany({ data: { expiresAt: old } });
  const refreshed = await browser.get('/api/v1/me');
  expect(refreshed.status).toBe(200);
  expect(String(refreshed.headers['set-cookie'])).toMatch(
    /session_token=[^;]+;.*Max-Age=604800/,
  );
  const session = await test.db.client.session.findFirstOrThrow();
  expect(session.expiresAt.getTime()).toBeGreaterThan(old.getTime());
});

it('allows credentialed CORS for the web origin only', async () => {
  const preflight = (origin: string) =>
    test.app.inject({
      method: 'OPTIONS',
      url: '/api/v1/webhook-endpoints',
      headers: { origin, 'access-control-request-method': 'DELETE' },
    });
  const web = await preflight(WEB);
  expect(web.statusCode).toBe(204);
  expect(web.headers['access-control-allow-origin']).toBe(WEB);
  expect(web.headers['access-control-allow-credentials']).toBe('true');
  expect(web.headers['access-control-allow-methods']).toContain('DELETE');
  const other = await preflight('http://evil.test');
  expect(other.headers['access-control-allow-origin']).not.toBe(
    'http://evil.test',
  );
});
