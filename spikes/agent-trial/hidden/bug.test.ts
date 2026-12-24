import { afterAll, beforeAll, expect, it } from 'vitest';
import { signUp, startTestApp } from '../../testing.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
let user: Awaited<ReturnType<typeof signUp>>;
beforeAll(async () => {
  test = await startTestApp();
  user = await signUp(test.app, 'hidden@example.test');
}, 60_000);
afterAll(() => test.close());

const complete = async (body: object) => {
  const made = await user.post('/v1/tasks', { title: 'before' });
  const id = made.body!.id as string;
  await user.send('PATCH', `/v1/tasks/${id}`, { ...body, status: 'done' });
  const events = await test.db.client.outboxEvent.findMany();
  return events
    .map((e) => JSON.parse(e.payload) as { taskId: string; title: string })
    .filter((e) => e.taskId === id)
    .map((e) => e.title);
};

it('sends the new title when both change at once', async () => {
  expect(await complete({ title: 'after' })).toEqual(['after']);
});

it('sends the title when only the status changes', async () => {
  expect(await complete({})).toEqual(['before']);
});
