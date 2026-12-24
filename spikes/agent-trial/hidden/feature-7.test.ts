import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { JobDef } from './jobs/jobs.ts';
import { Client, signUp, startTestApp, testEnv } from './testing.ts';

const DAY = 86_400_000;
const DAYS = 7;
let db: Awaited<ReturnType<typeof startTestApp>>;
let app: NestFastifyApplication;
let jobs: readonly JobDef[];
// The real main.ts on a migrated database: a job that main.ts does not start does not count.
beforeAll(async () => {
  db = await startTestApp();
  Object.assign(process.env, testEnv, { DATABASE_URL: db.url, PORT: '0' }, { BOOKMARK_RETENTION_DAYS: '7' });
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

it('is private to its owner', async () => {
  const [a, b] = [await signUp(app, 'a@example.test'), await signUp(app, 'b@example.test')];
  const body = { url: 'https://example.test/1', title: 'One' };
  const made = await a.post('/v1/bookmarks', body);
  expect(made.status).toBe(201);
  expect(made.body).toMatchObject(body);
  expect(typeof made.body!.createdAt).toBe('string');
  const path = `/v1/bookmarks/${made.body!.id as string}`;
  expect(await urls(b)).toEqual([]);
  expect((await b.send('DELETE', path)).status).toBe(404);
  expect(await urls(a)).toEqual([body.url]);
  // The same link is fine for another user.
  expect((await b.post('/v1/bookmarks', body)).status).toBe(201);
  expect((await a.send('DELETE', path)).status).toBeLessThan(300);
  expect(await urls(a)).toEqual([]);
  expect(await urls(b)).toEqual([body.url]);
  expect((await new Client(app).get('/v1/bookmarks')).status).toBe(401);
});

it('refuses a second save of the same url, also in parallel', async () => {
  const user = await signUp(app, 'twice@example.test');
  const body = { url: 'https://example.test/2' };
  const made = await Promise.all([1, 2, 3].map(() => user.post('/v1/bookmarks', body)));
  expect(made.map((m) => m.status).sort()).toEqual([201, 409, 409]);
  expect(made.find((m) => m.status === 201)!.body).toMatchObject({ title: null });
  expect(await urls(user)).toHaveLength(1);
});

it('lists the newest first', async () => {
  const user = await signUp(app, 'order@example.test');
  for (const n of [1, 2, 3]) {
    await user.post('/v1/bookmarks', { url: `https://example.test/${n}` });
    await new Promise((done) => setTimeout(done, 5));
  }
  expect(await urls(user)).toEqual([3, 2, 1].map((n) => `https://example.test/${n}`));
});

it('refuses bad input', async () => {
  const user = await signUp(app, 'bad@example.test');
  const url = 'https://example.test/';
  for (const body of [
    {},
    { url: 'nope' },
    { url: 'javascript:alert(1)' },
    { url: 'ftp://example.test/a' },
    { url: url + 'x'.repeat(2000) },
    { url, title: 'x'.repeat(201) },
  ])
    expect((await user.post('/v1/bookmarks', body)).status).toBe(400);
});
