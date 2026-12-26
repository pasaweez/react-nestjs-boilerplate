import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveGateway } from '../../live/live.gateway.ts';
import { signUp, startTestApp } from '../../testing.ts';
import { REMINDER_LEAD_MS, remindDueTasks } from './task-reminders.ts';
import { TASKS_REPOSITORY, type TasksRepository } from './tasks.repository.ts';

const MINUTE = 60_000;
let test: Awaited<ReturnType<typeof startTestApp>>;
let ownerId: string;
let user: Awaited<ReturnType<typeof signUp>>;
beforeAll(async () => {
  test = await startTestApp();
  user = await signUp(test.app, 'a@example.test');
  ownerId = (await user.get('/api/v1/me')).body!.id as string;
}, 60_000);
afterAll(() => test.close());

const now = new Date();
const inMinutes = (minutes: number) =>
  new Date(now.getTime() + minutes * MINUTE).toISOString();
const scan = () =>
  remindDueTasks(
    test.app.get<TasksRepository>(TASKS_REPOSITORY),
    test.app.get(LiveGateway),
    now,
  );
const create = async (dueAt: string | null, status = 'todo') =>
  (await user.post('/api/v1/tasks', { title: 'Pay rent', status, dueAt })).body!
    .id as string;
const patch = async (id: string, body: object) =>
  expect((await user.send('PATCH', `/api/v1/tasks/${id}`, body)).status).toBe(
    200,
  );
const reminders = async (taskId: string) =>
  (
    await test.db.client.outboxEvent.findMany({
      where: { eventType: 'task.reminder' },
      orderBy: { createdAt: 'asc' },
    })
  )
    .map((e) => JSON.parse(e.payload) as { taskId: string; dueAt: string })
    .filter((data) => data.taskId === taskId);

describe('Due-date reminders', () => {
  it('One reminder per due date', async () => {
    const dueAt = inMinutes(30);
    const id = await create(dueAt);
    const before = (await user.get(`/api/v1/tasks/${id}`)).body;
    // Two overlapping scans in one process, then three more.
    await Promise.all([scan(), scan()]);
    for (let i = 0; i < 3; i++) await scan();
    const first = { taskId: id, title: 'Pay rent', dueAt, ownerId };
    expect(await reminders(id)).toEqual([first]);
    // The mark is internal: the task the user sees is the same, `updatedAt` too.
    expect((await user.get(`/api/v1/tasks/${id}`)).body).toEqual(before);

    // An edit that keeps the due date, also one that sends it again, is not a new due date.
    await patch(id, { title: 'Pay the rent', dueAt });
    await scan();
    expect(await reminders(id)).toEqual([first]);

    await patch(id, { dueAt: inMinutes(40) });
    await scan();
    expect((await reminders(id)).map((r) => r.dueAt)).toEqual([
      dueAt,
      inMinutes(40),
    ]);
  });

  it('reminds only open tasks inside the window', async () => {
    const lead = REMINDER_LEAD_MS / MINUTE;
    const edge = await create(inMinutes(lead));
    const none = [
      await create(inMinutes(30), 'done'),
      await create(null),
      await create(inMinutes(-1)),
      await create(inMinutes(lead + 1)),
    ];
    await scan();
    expect(await reminders(edge)).toHaveLength(1);
    for (const id of none) expect(await reminders(id)).toEqual([]);
  });

  it('A failed event write leaves the reminder for the next scan', async () => {
    const id = await create(inMinutes(30));
    const { client } = test.db;
    await client.$executeRaw`CREATE TRIGGER "fail_outbox" BEFORE INSERT ON "OutboxEvent"
      BEGIN SELECT RAISE(ABORT, 'forced'); END`;
    await expect(scan()).rejects.toThrow();
    await client.$executeRaw`DROP TRIGGER "fail_outbox"`;
    expect(await reminders(id)).toEqual([]);
    await scan();
    expect(await reminders(id)).toHaveLength(1);
  });

  it('One scan reminds more tasks than one batch', async () => {
    const { client } = test.db;
    await client.task.createMany({
      data: Array.from({ length: 250 }, () => ({
        ownerId: 'many',
        title: 'x',
        dueAt: inMinutes(10),
      })),
    });
    await scan();
    expect(await client.outboxEvent.count({ where: { ownerId: 'many' } })).toBe(
      250,
    );
  });
});
