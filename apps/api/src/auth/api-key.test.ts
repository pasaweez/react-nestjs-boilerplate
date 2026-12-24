import { afterAll, beforeAll, expect, it } from 'vitest';
import { signUp, startTestApp, testEnv } from '../testing.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
}, 60_000);
afterAll(() => test.close());

// The settings page shows this as "Last used".
it('sets lastRequest when mcp verifies a key', async () => {
  const client = await signUp(test.app, 'keys@example.test');
  const { body } = await client.post('/api/auth/api-key/create', {
    name: 'ci',
  });
  const lastRequest = async () => {
    const list = await client.get('/api/auth/api-key/list');
    const keys = list.body?.apiKeys as { lastRequest: string | null }[];
    return keys[0].lastRequest;
  };
  expect(await lastRequest()).toBeNull();

  const verified = await client.send(
    'POST',
    '/internal/api-keys/verify',
    { key: body?.key },
    { 'x-internal-token': testEnv.INTERNAL_TOKEN },
  );
  expect(verified.body?.userId).toBeTruthy();
  expect(await lastRequest()).not.toBeNull();
});
