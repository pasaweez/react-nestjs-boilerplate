import { afterAll, beforeAll, expect, it } from 'vitest';
import type { startTestApp as Start } from '../../testing.ts';

const DAY = 86_400_000;
const DAYS = 30;
let test: Awaited<ReturnType<typeof Start>>;
let examples: typeof import('../../examples.ts');
beforeAll(async () => {
  delete process.env.TASK_RETENTION_DAYS;
  // Imported here: a config may read the environment when it loads.
  const { startTestApp } = await import('../../testing.ts');
  examples = await import('../../examples.ts');
  const env = process.env.TASK_RETENTION_DAYS
    ? { TASK_RETENTION_DAYS: process.env.TASK_RETENTION_DAYS }
    : {};
  test = await startTestApp({ env });
}, 60_000);
afterAll(() => test.close());

const job = () =>
  examples.apiExamples.jobs.find((j) => j.name === 'delete-old-tasks')!;
const run = () =>
  job().run({
    get: test.app.get.bind(test.app),
    queue: () => {
      throw new Error('no queue in this test');
    },
  });

it('is registered and runs once a day', () => {
  expect(job()?.every).toBe(DAY);
});

it('deletes only tasks completed before the limit', async () => {
  const { task } = test.db.client;
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  const make = (title: string, status: string, completedAt: Date | null) =>
    task.create({
      data: { ownerId: 'u', title, status, completedAt, createdAt: ago(400) },
    });
  await make('old', 'done', ago(DAYS + 1));
  await make('new', 'done', ago(DAYS - 1));
  await make('open', 'todo', null);
  await make('doing', 'doing', null);
  await run();
  await run();
  const left = await task.findMany({ where: { ownerId: 'u' } });
  expect(left.map((t) => t.title).sort()).toEqual(['doing', 'new', 'open']);
});
