import { afterAll, beforeAll, expect, it } from 'vitest';
import { signUp, startTestApp } from '../../testing.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
let user: Awaited<ReturnType<typeof signUp>>;
beforeAll(async () => {
  test = await startTestApp();
  user = await signUp(test.app, 'hidden@example.test');
}, 60_000);
afterAll(() => test.close());

it('is normal when it is not given', async () => {
  const { status, body } = await user.post('/v1/tasks', { title: 'a' });
  expect(status).toBe(201);
  expect(body).toMatchObject({ priority: 'normal' });
});

it('is stored, listed and changed', async () => {
  const made = await user.post('/v1/tasks', { title: 'b', priority: 'high' });
  const id = made.body!.id as string;
  expect((await user.get(`/v1/tasks/${id}`)).body).toMatchObject({
    priority: 'high',
  });
  const list = (await user.get('/v1/tasks')).body as unknown as {
    id: string;
    priority: string;
  }[];
  expect(list.find((t) => t.id === id)?.priority).toBe('high');
  const changed = await user.send('PATCH', `/v1/tasks/${id}`, {
    priority: 'low',
  });
  expect(changed.body).toMatchObject({ priority: 'low', title: 'b' });
});

it('stays when another field changes', async () => {
  const made = await user.post('/v1/tasks', { title: 'c', priority: 'high' });
  const changed = await user.send('PATCH', `/v1/tasks/${made.body!.id as string}`, {
    title: 'c2',
  });
  expect(changed.body).toMatchObject({ priority: 'high', title: 'c2' });
});

it('refuses another value', async () => {
  const body = { title: 'd', priority: 'urgent' };
  expect((await user.post('/v1/tasks', body)).status).toBe(400);
});

it('is normal in the database for a row that does not name it', async () => {
  const { client } = test.db;
  await client.$executeRaw`INSERT INTO "Task" ("id", "ownerId", "title", "updatedAt")
    VALUES ('old', 'x', 'old', CURRENT_TIMESTAMP)`;
  const rows = await client.$queryRaw<{ priority: string }[]>`
    SELECT "priority" FROM "Task" WHERE "id" = 'old'`;
  expect(rows[0].priority).toBe('normal');
});
