import { MAX_TASKS_PER_USER } from '@repo/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signUp, startTestApp, testEnv, type Client } from '../../testing.ts';
import { TasksPrismaRepository } from './tasks.prisma-repository.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
}, 60_000);
afterAll(() => test.close());

const userId = async (user: Client) =>
  (await user.get('/api/v1/me')).body!.id as string;
const row = (id: string) =>
  test.db.client.task.findUniqueOrThrow({ where: { id } });
const create = async (user: Client, task: object) => {
  const response = await user.post('/api/v1/tasks', task);
  expect(response.status).toBe(201);
  return response.body!.id as string;
};

describe('Tasks', () => {
  it('Tasks are private to their owner', async () => {
    const a = await signUp(test.app, 'a@example.test');
    const b = await signUp(test.app, 'b@example.test');
    const id = await create(a, { title: 'Pay rent' });
    const before = await row(id);
    expect(before.ownerId).toBe(await userId(a));

    expect((await b.get('/api/v1/tasks')).body).toEqual({
      items: [],
      nextCursor: null,
    });
    expect((await b.get(`/api/v1/tasks/${id}`)).status).toBe(404);
    const patch = await b.send('PATCH', `/api/v1/tasks/${id}`, {
      title: 'Mine',
    });
    expect(patch.status).toBe(404);
    expect((await b.send('DELETE', `/api/v1/tasks/${id}`)).status).toBe(404);
    expect(await row(id)).toEqual(before);
    // The owner comes from the session: a client cannot name one.
    const forged = { title: 'x', ownerId: before.ownerId };
    expect((await b.post('/api/v1/tasks', forged)).status).toBe(400);

    // The same routes work for the owner.
    expect((await a.get('/api/v1/tasks')).body).toMatchObject({
      items: [{ id }],
    });
    expect((await a.get(`/api/v1/tasks/${id}`)).status).toBe(200);
    expect((await a.send('DELETE', `/api/v1/tasks/${id}`)).status).toBe(204);
    expect((await a.get(`/api/v1/tasks/${id}`)).status).toBe(404);
  });

  it('Bad input', async () => {
    const user = await signUp(test.app, 'bad@example.test');
    const cases = [
      ['title', { title: '   ' }],
      ['title', { title: 'x'.repeat(201) }],
      ['status', { title: 'x', status: 'blocked' }],
      ['dueAt', { title: 'x', dueAt: 'tomorrow' }],
      ['dueAt', { title: 'x', dueAt: '9999-12-31T23:59:59-14:00' }],
    ] as const;
    for (const [field, body] of cases) {
      const response = await user.post('/api/v1/tasks', body);
      expect(response.status).toBe(400);
      expect(response.body!.message).toEqual([
        expect.stringMatching(`^${field}: `),
      ]);
    }
    const where = { ownerId: await userId(user) };
    expect(await test.db.client.task.count({ where })).toBe(0);
  });

  it('completedAt follows the status', async () => {
    const user = await signUp(test.app, 'done@example.test');
    const id = await create(user, {
      title: 'x',
      status: 'doing',
      dueAt: '2030-01-01T09:00:00+07:00',
    });
    const patch = async (body: object) => {
      const response = await user.send('PATCH', `/api/v1/tasks/${id}`, body);
      expect(response.status).toBe(200);
      return row(id);
    };
    expect((await row(id)).completedAt).toBeNull();

    const done = await patch({ status: 'done' });
    expect(done.completedAt).toBeInstanceOf(Date);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect((await patch({ status: 'done' })).completedAt).toEqual(
      done.completedAt,
    );
    // A partial update resets nothing.
    expect(await patch({ title: 'y' })).toMatchObject({
      title: 'y',
      status: 'done',
      completedAt: done.completedAt,
      dueAt: new Date('2030-01-01T02:00:00Z'),
    });
    expect((await patch({ dueAt: null })).dueAt).toBeNull();
    expect((await patch({ status: 'todo' })).completedAt).toBeNull();

    const born = await create(user, { title: 'z', status: 'done' });
    expect((await row(born)).completedAt).toBeInstanceOf(Date);
  });

  it('raises task.completed once per completion, and rolls back with it', async () => {
    const user = await signUp(test.app, 'events@example.test');
    const ownerId = await userId(user);
    const id = await create(user, { title: 'x', status: 'doing' });
    const patch = async (body: object) =>
      (await user.send('PATCH', `/api/v1/tasks/${id}`, body)).status;
    const events = async () =>
      (
        await test.db.client.outboxEvent.findMany({
          where: { ownerId },
          orderBy: { createdAt: 'asc' },
        })
      ).map((e) => ({
        type: e.eventType,
        data: JSON.parse(e.payload) as object,
      }));

    // The event and the task change are one transaction.
    const { client } = test.db;
    await client.$executeRaw`CREATE TRIGGER "fail_outbox" BEFORE INSERT ON "OutboxEvent"
      BEGIN SELECT RAISE(ABORT, 'forced'); END`;
    expect(await patch({ status: 'done' })).toBe(500);
    await client.$executeRaw`DROP TRIGGER "fail_outbox"`;
    expect(await row(id)).toMatchObject({ status: 'doing', completedAt: null });
    expect(await events()).toEqual([]);

    expect(await patch({ title: 'y', status: 'done' })).toBe(200);
    const first = {
      type: 'task.completed',
      data: {
        taskId: id,
        title: 'y',
        completedAt: (await row(id)).completedAt!.toISOString(),
        ownerId,
      },
    };
    expect(await events()).toEqual([first]);
    // A repeat and an edit of a done task raise nothing.
    expect(await patch({ status: 'done' })).toBe(200);
    expect(await patch({ title: 'z' })).toBe(200);
    expect(await events()).toEqual([first]);

    expect(await patch({ status: 'todo' })).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await patch({ status: 'done' })).toBe(200);
    expect(await events()).toHaveLength(2);

    // A task that is created as done was never completed here.
    await create(user, { title: 'born done', status: 'done' });
    expect(await events()).toHaveLength(2);
  });

  it('opens the internal routes with the internal token only', async () => {
    const user = await signUp(test.app, 'internal@example.test');
    const body = { userId: await userId(user), input: {} };
    const list = (headers: Record<string, string>) =>
      test.app.inject({
        method: 'POST',
        url: '/internal/tasks/list',
        headers,
        payload: body,
      });
    expect((await list({ cookie: user.cookieHeader() })).statusCode).toBe(401);
    const token = { 'x-internal-token': testEnv.INTERNAL_TOKEN };
    expect((await list(token)).statusCode).toBe(200);
  });

  it('refuses a task over the limit, also for parallel creates', async () => {
    const user = await signUp(test.app, 'full@example.test');
    const ownerId = await userId(user);
    await test.db.client.task.createMany({
      data: Array.from({ length: MAX_TASKS_PER_USER - 1 }, () => ({
        ownerId,
        title: 'x',
      })),
    });
    // Straight to the repository: parallel HTTP requests arrive one by one and would not overlap.
    const tasks = new TasksPrismaRepository(test.db);
    const data = {
      title: 'last',
      status: 'todo',
      dueAt: null,
      completedAt: null,
    } as const;
    const created = await Promise.all(
      Array.from({ length: 10 }, () =>
        tasks.create(ownerId, data, MAX_TASKS_PER_USER),
      ),
    );
    expect(created.filter(Boolean)).toHaveLength(1);
    expect((await user.post('/api/v1/tasks', { title: 'x' })).status).toBe(409);
    expect(await test.db.client.task.count({ where: { ownerId } })).toBe(
      MAX_TASKS_PER_USER,
    );
  }, 30_000);
});

/**
 * `Task 1` is the newest, and each six in a row share one time. Written in a fixed shuffled order,
 * and the ids go down as the number goes up.
 */
async function seed(user: Client, count: number) {
  const ownerId = await userId(user);
  const data = Array.from({ length: count }, (_, i) => ({
    id: `${ownerId}-${999 - i}`,
    ownerId,
    title: `Task ${i + 1}`,
    createdAt: new Date(Date.UTC(2026, 0, 1) - Math.floor(i / 6) * 60_000),
  }));
  let random = 37;
  for (let i = data.length - 1; i > 0; i--) {
    random = (random * 48_271) % 2_147_483_647;
    const j = random % (i + 1);
    [data[i], data[j]] = [data[j], data[i]];
  }
  await test.db.client.task.createMany({ data });
}
/** `Task 1` is the newest. The tasks that are done were finished in the opposite order. */
async function withStatuses(user: Client, statuses: string[]) {
  const ownerId = await userId(user);
  await test.db.client.task.createMany({
    data: statuses.map((status, i) => ({
      ownerId,
      title: `Task ${i + 1}`,
      status,
      createdAt: new Date(Date.UTC(2026, 0, 1) - i * 60_000),
      completedAt: status === 'done' ? new Date(Date.UTC(2026, 1, 1, i)) : null,
    })),
  });
}
type TaskPage = { items: { title: string }[]; nextCursor: string | null };
const list = async (user: Client, query = '') => {
  const response = await user.get(`/api/v1/tasks${query}`);
  expect(response.status).toBe(200);
  return response.body as TaskPage;
};
/** `Task 1`, `Task 2`, ... */
const titled = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `Task ${from + i}`);
const titles = (page: TaskPage) => page.items.map((task) => task.title);

describe('Paged lists', () => {
  it('gives 20 tasks and a cursor when there are more', async () => {
    const user = await signUp(test.app, 'first@example.test');
    await seed(user, 45);
    const page = await list(user);
    expect(page.items).toHaveLength(20);
    expect(page.nextCursor).toEqual(expect.any(String));
  });

  it('follows the cursor to the end, each task once, also across equal times', async () => {
    const user = await signUp(test.app, 'follow@example.test');
    await seed(user, 45);
    const first = await list(user);
    const second = await list(user, `?cursor=${first.nextCursor}`);
    const third = await list(user, `?cursor=${second.nextCursor}`);
    expect(titles(first)).toEqual(titled(1, 20));
    expect(titles(second)).toEqual(titled(21, 40));
    expect(titles(third)).toEqual(titled(41, 45));
    expect(third.nextCursor).toBeNull();
  });

  it('has no next cursor when the page holds the last task', async () => {
    const user = await signUp(test.app, 'exact@example.test');
    expect((await user.get('/api/v1/tasks')).body).toEqual({
      items: [],
      nextCursor: null,
    });
    await seed(user, 20);
    const page = await list(user);
    expect(page.items).toHaveLength(20);
    expect(page.nextCursor).toBeNull();
  });

  it('takes a limit from 1 to 100 and no other query', async () => {
    const user = await signUp(test.app, 'limits@example.test');
    await seed(user, 101);
    expect((await list(user, '?limit=1')).items).toHaveLength(1);
    expect((await list(user, '?limit=100')).items).toHaveLength(100);
    for (const query of [
      'limit=0',
      'limit=101',
      'limit=1.5',
      'limit=abc',
      'page=2',
      'state=todo',
    ])
      expect((await user.get(`/api/v1/tasks?${query}`)).status, query).toBe(
        400,
      );
  });

  it('refuses a cursor that it cannot have made', async () => {
    const user = await signUp(test.app, 'cursor@example.test');
    for (const cursor of ['not-a-cursor', ''])
      expect((await user.get(`/api/v1/tasks?cursor=${cursor}`)).status).toBe(
        400,
      );
  });

  it("gives only your own rows for another user's cursor", async () => {
    const a = await signUp(test.app, 'cursor-a@example.test');
    const b = await signUp(test.app, 'cursor-b@example.test');
    await seed(a, 3);
    const ownerId = await userId(b);
    // The cursor of A is at its `Task 2`, 2026-01-01T00:00:00.000Z.
    await test.db.client.task.createMany({
      data: [
        { ownerId, title: 'newer', createdAt: new Date('2026-06-01') },
        { ownerId, title: 'older', createdAt: new Date('2025-06-01') },
      ],
    });
    const { nextCursor } = await list(a, '?limit=2');
    const page = await list(b, `?cursor=${nextCursor}`);
    expect(titles(page)).toEqual(['older']);
  });

  it('starts at the next older task when the row of the cursor is deleted', async () => {
    const user = await signUp(test.app, 'deleted@example.test');
    await seed(user, 45);
    const { items, nextCursor } = await list(user);
    const last = items[19] as unknown as { id: string };
    expect((await user.send('DELETE', `/api/v1/tasks/${last.id}`)).status).toBe(
      204,
    );
    const page = await list(user, `?cursor=${nextCursor}`);
    expect(titles(page)).toEqual(titled(21, 40));
  });

  it('repeats and skips nothing when a task is added between two pages', async () => {
    const user = await signUp(test.app, 'added@example.test');
    await seed(user, 45);
    const { nextCursor } = await list(user);
    await create(user, { title: 'Added later' });
    const page = await list(user, `?cursor=${nextCursor}`);
    expect(titles(page)).toEqual(titled(21, 40));
  });

  it('pages the open tasks: to do and doing', async () => {
    const user = await signUp(test.app, 'open@example.test');
    await withStatuses(user, ['done', 'done', 'done', 'todo', 'doing', 'todo']);
    const first = await list(user, '?state=open&limit=2');
    expect(titles(first)).toEqual(['Task 4', 'Task 5']);
    expect(first.nextCursor).not.toBeNull();
    const second = await list(
      user,
      `?state=open&limit=2&cursor=${first.nextCursor}`,
    );
    expect(titles(second)).toEqual(['Task 6']);
    expect(second.nextCursor).toBeNull();
  });

  it('pages the done tasks, newest created first', async () => {
    const user = await signUp(test.app, 'state-done@example.test');
    await withStatuses(user, ['done', 'todo', 'done', 'doing']);
    const done = await list(user, '?state=done');
    expect(titles(done)).toEqual(['Task 1', 'Task 3']);
    expect(titles(await list(user))).toEqual(titled(1, 4));
  });

  it('filters and pages the internal list in the database', async () => {
    const user = await signUp(test.app, 'tool@example.test');
    const ownerId = await userId(user);
    const task = (title: string, day: number, due: string | null) => ({
      ownerId,
      title,
      createdAt: new Date(Date.UTC(2026, 0, day)),
      dueAt: due ? new Date(due) : null,
    });
    await test.db.client.task.createMany({
      data: [
        task('older match', 1, '2027-01-01'),
        task('newer match', 2, '2027-01-02'),
        { ...task('not todo', 3, '2027-01-01'), status: 'doing' },
        task('due too late', 4, '2029-01-01'),
        task('no due date', 5, null),
      ],
    });
    const call = (input: object) =>
      test.app.inject({
        method: 'POST',
        url: '/internal/tasks/list',
        headers: { 'x-internal-token': testEnv.INTERNAL_TOKEN },
        payload: { userId: ownerId, input },
      });
    const input = {
      status: 'todo',
      dueBefore: '2028-01-01T00:00:00Z',
      limit: 1,
    };
    const first = (await call(input)).json() as TaskPage;
    expect(titles(first)).toEqual(['newer match']);
    const second = (
      await call({ ...input, cursor: first.nextCursor })
    ).json() as TaskPage;
    expect(titles(second)).toEqual(['older match']);
    expect(second.nextCursor).toBeNull();
    expect((await call({ limit: 101 })).statusCode).toBe(400);
  });
});
