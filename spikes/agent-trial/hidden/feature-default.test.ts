import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { JobDef } from './jobs/jobs.ts';
import { Client, signUp, startTestApp, testEnv } from './testing.ts';

const DAY = 86_400_000;
const DAYS = 365;
let db: Awaited<ReturnType<typeof startTestApp>>;
let app: NestFastifyApplication;
let jobs: readonly JobDef[];
// The real main.ts on a migrated database: a job that main.ts does not start does not count.
beforeAll(async () => {
  db = await startTestApp();
  Object.assign(process.env, testEnv, { DATABASE_URL: db.url, PORT: '0' }, {});
  const { Jobs } = await import('./jobs/jobs.ts');
  vi.spyOn(Jobs.prototype, 'start').mockImplementation(
    (started: Pick<INestApplicationContext, 'get'>, _url, list) => {
      app = started as NestFastifyApplication;
      jobs = list;
      return Promise.resolve();
    },
  );
  await import('./main.ts');
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await app?.close();
  await db.close();
});
const urls = async (user: Client) =>
  ((await user.get('/v1/bookmarks')).body as unknown as { url: string }[]).map(
    (b) => b.url,
  );

it('the job runs once a day and deletes only what is older than the limit', async () => {
  const job = jobs.find((j) => j.name === 'delete-old-bookmarks')!;
  expect(job?.every).toBe(DAY);
  const start = Date.now();
  const at = (days: number) =>
    vi.useFakeTimers({ toFake: ['Date'], now: start - days * DAY });
  for (const [name, age] of [
    ['old', DAYS + 1],
    ['new', DAYS - 1],
  ] as const) {
    at(age);
    const user = await signUp(app, `${name}@example.test`);
    const made = await user.post('/v1/bookmarks', { url: 'https://a.test/x' });
    expect(made.status).toBe(201);
  }
  vi.useRealTimers();
  const context = {
    get: app.get.bind(app),
    queue: () => {
      throw new Error('no queue in this test');
    },
  };
  await job.run(context);
  await job.run(context);
  // New sessions: the ones above were made in the past.
  const again = async (name: string) => {
    const user = new Client(app);
    await user.post('/api/auth/sign-in/email', {
      email: `${name}@example.test`,
      password: 'correct horse battery staple',
    });
    return urls(user);
  };
  expect(await again('old')).toEqual([]);
  expect(await again('new')).toEqual(['https://a.test/x']);
});
