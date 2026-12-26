// Example E8 behind the gateway: its body limit, and the volume that keeps the files.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { pdf } from '../../../api/src/examples/tasks/attachments.fixtures.ts';
import { compose } from '../compose.ts';
import { API_BASE, COMPOSE, PASSWORD, WEB } from '../env.ts';

test.skip(!COMPOSE, 'needs the compose stack: pnpm test:e2e:compose');

const headers = { origin: WEB };

/** A new account with one task: the URL of its files. */
async function start(request: APIRequestContext, email: string) {
  const signUp = await request.post(`${API_BASE}/auth/sign-up/email`, {
    headers,
    data: { name: 'Test', email, password: PASSWORD },
  });
  expect(signUp.status()).toBe(200);
  const task = await request.post(`${API_BASE}/v1/tasks`, {
    headers,
    data: { title: 'x' },
  });
  const { id } = (await task.json()) as { id: string };
  return `${API_BASE}/v1/tasks/${id}/attachments`;
}

const upload = (request: APIRequestContext, url: string, size: number) =>
  request.post(url, {
    headers,
    multipart: {
      file: { name: 'a.pdf', mimeType: 'application/pdf', buffer: pdf(size) },
    },
  });

test('attachments through the gateway, and in a new container of api', async ({
  request,
  playwright,
}) => {
  const url = await start(request, 'compose-files@example.test');
  const stored = await upload(request, url, 5_242_880);
  expect(stored.status()).toBe(201);
  const { id } = (await stored.json()) as { id: string };

  // A new container keeps only what is on the volume.
  const up = ['up', '--detach', '--no-deps', '--no-build', '--wait'];
  compose([...up, '--force-recreate', 'api']);
  const file = `${API_BASE}/v1/attachments/${id}/file`;
  await expect
    .poll(async () => (await request.get(file)).status(), { timeout: 30_000 })
    .toBe(200);
  expect(await (await request.get(file)).body()).toEqual(pdf(5_242_880));

  // A little over the limit: api answers. Far over: the gateway does.
  const over = await upload(request, url, 5_242_881);
  expect(over.status()).toBe(413);
  expect(over.headers()['content-type']).toContain('application/json');
  const far = await upload(request, url, 7_000_000);
  expect(far.status()).toBe(413);
  expect(far.headers()['content-type']).toBe('text/html');

  const other = await playwright.request.newContext();
  await start(other, 'compose-other@example.test');
  expect((await upload(other, url, 5_242_880)).status()).toBe(404);
  await other.dispose();

  const large = { title: 'x'.repeat(2_000_000) };
  const json = await request.post(`${API_BASE}/v1/tasks`, {
    headers,
    data: large,
  });
  expect(json.status()).toBe(413);
  expect(json.headers()['content-type']).toContain('application/json');
  const mcp = await request.post(`${WEB}/mcp`, { headers, data: large });
  expect(mcp.status()).toBe(413);
  expect(mcp.headers()['content-type']).toBe('text/html');
});
