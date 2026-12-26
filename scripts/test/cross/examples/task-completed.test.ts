// Examples E3 and E5: a reminder and a completed task reach the subscribed endpoints of the owner.
import addFormats from 'ajv-formats';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { Redis } from 'ioredis';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { apiExamples } from '../../../../apps/api/src/examples.ts';
import { Jobs } from '../../../../apps/api/src/jobs/jobs.ts';
import { relayOutboxJob } from '../../../../apps/api/src/outbox/outbox.jobs.ts';
import { signUp } from '../../../../apps/api/src/testing.ts';
import { parseWorkerConfig } from '../../../../apps/events/src/config.ts';
import { PrismaClient } from '../../../../apps/events/src/generated/client.ts';
import { startWorker } from '../../../../apps/events/src/jobs/start-worker.ts';
import { startStack, TOKEN } from '../harness.ts';
import { MONGO_URL } from '../mongo.ts';
import { REDIS_URL } from '../redis.ts';

const mongo = new PrismaClient({ datasourceUrl: MONGO_URL });
const redis = new Redis(REDIS_URL, { lazyConnect: true });
let stack: Awaited<ReturnType<typeof startStack>>;
let stopWorker: () => unknown;

beforeAll(async () => {
  stack = await startStack();
  await stack.api
    .get(Jobs)
    .start(stack.api, REDIS_URL, [
      relayOutboxJob,
      ...apiExamples.jobs.map((job) => ({ ...job, every: 1_000 })),
    ]);
  stopWorker = startWorker(
    parseWorkerConfig({
      EVENTS_DATABASE_URL: MONGO_URL,
      INTERNAL_TOKEN: TOKEN,
      REDIS_URL,
    }),
    { pollMs: 100 },
  );
}, 60_000);
afterAll(async () => {
  await stack.api.get(Jobs).beforeApplicationShutdown();
  await stopWorker();
  await mongo.webhookEndpoint.deleteMany(); // cascades to deliveries
  await redis.flushall();
  await stack.close();
  await mongo.$disconnect();
  redis.disconnect();
});

it('Completing a task writes one delivery per endpoint', async () => {
  const alice = await signUp(stack.api, 'alice@example.test');
  const bob = await signUp(stack.api, 'bob@example.test');
  const id = async (user: typeof alice) =>
    (await user.get('/api/v1/me')).body?.id as string;
  const aliceId = await id(alice);
  // A loopback URL: the worker refuses to send it, so nothing leaves this machine.
  const endpoint = async (ownerId: string, eventTypes: string[]) =>
    (
      await mongo.webhookEndpoint.create({
        data: { ownerId, url: 'https://127.0.0.1/', eventTypes, secrets: [] },
      })
    ).id;
  const subscribed = [
    await endpoint(aliceId, ['task.completed']),
    await endpoint(aliceId, ['task.completed']),
  ];
  await endpoint(aliceId, []);
  await endpoint(await id(bob), ['task.completed']);

  const task = await alice.post('/api/v1/tasks', { title: 'Pay rent' });
  const path = `/api/v1/tasks/${task.body?.id as string}`;
  const complete = async () =>
    (await alice.send('PATCH', path, { status: 'done' })).body?.completedAt;
  const deliveries = () => mongo.delivery.findMany();
  const until = (count: number) =>
    expect
      .poll(async () => (await deliveries()).length, { timeout: 20_000 })
      .toBe(count);

  const completedAt = await complete();
  await until(2);
  const first = await deliveries();
  expect(first.map((d) => d.endpointId).sort()).toEqual(subscribed.sort());
  const openapi = JSON.parse(
    readFileSync(
      new URL('../../../../apps/api/openapi.json', import.meta.url),
      'utf8',
    ),
  );
  const ajv = new Ajv2020();
  addFormats.default(ajv);
  const validate = ajv.compile(
    openapi.webhooks['task.completed'].post.requestBody.content[
      'application/json'
    ].schema,
  );
  for (const { payload } of first) {
    expect(payload).toMatchObject({
      type: 'task.completed',
      data: {
        taskId: task.body?.id,
        title: 'Pay rent',
        completedAt,
        ownerId: aliceId,
      },
    });
    validate(payload);
    expect(validate.errors).toBeNull();
  }

  // Reopened and completed again: a second event, with its own webhook ids.
  await alice.send('PATCH', path, { status: 'todo' });
  await complete();
  await until(4);
  await new Promise((done) => setTimeout(done, 1_500)); // a late extra would arrive now
  const all = await deliveries();
  expect(all).toHaveLength(4);
  expect(new Set(all.map((d) => d.webhookId)).size).toBe(4);
});

it('A task due soon writes one reminder delivery', async () => {
  const carol = await signUp(stack.api, 'carol@example.test');
  const ownerId = (await carol.get('/api/v1/me')).body?.id as string;
  await mongo.webhookEndpoint.create({
    data: {
      ownerId,
      url: 'https://127.0.0.1/',
      eventTypes: ['task.reminder'],
      secrets: [],
    },
  });
  const dueAt = new Date(Date.now() + 30 * 60_000).toISOString();
  const task = await carol.post('/api/v1/tasks', { title: 'Pay rent', dueAt });
  const reminders = () =>
    mongo.delivery.findMany({ where: { eventType: 'task.reminder' } });
  await expect
    .poll(async () => (await reminders()).length, { timeout: 20_000 })
    .toBe(1);
  await new Promise((done) => setTimeout(done, 2_500)); // two more scans
  const all = await reminders();
  expect(all).toHaveLength(1);
  expect(all[0]!.payload).toMatchObject({
    type: 'task.reminder',
    data: { taskId: task.body?.id, title: 'Pay rent', dueAt, ownerId },
  });
});
