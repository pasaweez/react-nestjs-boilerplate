import addFormats from 'ajv-formats';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Webhook } from 'standardwebhooks';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { Jobs, SCHEDULE_QUEUE } from '../../../apps/api/src/jobs/jobs.ts';
import { relayOutboxJob } from '../../../apps/api/src/outbox/outbox.jobs.ts';
import { appendEvents } from '../../../apps/api/src/outbox/outbox.prisma-repository.ts';
import { signUp, type Client } from '../../../apps/api/src/testing.ts';
import { parseWorkerConfig } from '../../../apps/events/src/config.ts';
import { DeliveriesPrismaRepository } from '../../../apps/events/src/deliveries/deliveries.prisma-repository.ts';
import { PrismaClient } from '../../../apps/events/src/generated/client.ts';
import { startWorker } from '../../../apps/events/src/jobs/start-worker.ts';
import { attacks, startCanary } from './attacks.ts';
import { startStack, TOKEN } from './harness.ts';
import { MONGO_URL } from './mongo.ts';
import { probeCatalog } from './probe-event.ts';
import { startProcess } from './processes.ts';
import { REDIS_URL } from './redis.ts';

const SECRET = `whsec_${Buffer.alloc(32, 7).toString('base64')}`;
const env = {
  EVENTS_DATABASE_URL: MONGO_URL,
  INTERNAL_TOKEN: TOKEN,
  REDIS_URL,
};
/** Only the local receivers of these tests. */
const allowIps = ['127.0.0.1'];

const mongo = new PrismaClient({ datasourceUrl: MONGO_URL });
const redis = new Redis(REDIS_URL, { lazyConnect: true });
let stack: Awaited<ReturnType<typeof startStack>>;
let alice: Client;
let aliceId: string;
const cleanups: (() => unknown)[] = [];

beforeAll(async () => {
  stack = await startStack();
  alice = await signUp(stack.api, 'path@example.test');
  const me = (await alice.get('/api/v1/me')).body as { id: string };
  aliceId = me.id;
}, 60_000);
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  await mongo.webhookEndpoint.deleteMany(); // cascades to deliveries
  await redis.flushall();
});
afterAll(async () => {
  await stack.close();
  await mongo.$disconnect();
  redis.disconnect();
});

interface Seen {
  headers: Record<string, string>;
  body: string;
}
/** A local receiver. `answer` gets the request number (1 first); 'drop' cuts the connection. */
async function receiver(answer: (n: number) => number | 'drop' = () => 200) {
  const seen: Seen[] = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const headers = request.headers as IncomingHttpHeaders &
        Record<string, string>;
      const status = answer(seen.push({ headers, body }));
      if (status === 'drop') return request.socket.destroy();
      setTimeout(() => response.writeHead(status).end(), 10);
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  cleanups.push(() => {
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/hook`, seen };
}

/** Straight into MongoDB: registration refuses local http URLs, as it must. */
const endpoint = (url: string, eventTypes: string[] = []) =>
  mongo.webhookEndpoint.create({
    data: { ownerId: aliceId, url, eventTypes, secrets: [SECRET] },
  });

const pending = (endpointId: string) => ({
  webhookId: `msg_${randomUUID()}`,
  eventId: randomUUID(),
  eventType: 'probe.created',
  eventKey: randomUUID(),
  endpointId,
  ownerId: aliceId,
  payload: { type: 'webhook.test', data: {} },
});

function worker(options: Parameters<typeof startWorker>[1]) {
  cleanups.push(
    startWorker(parseWorkerConfig(env), { pollMs: 100, ...options }),
  );
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const until = <T>(check: () => T | Promise<T>) =>
  expect.poll(check, { timeout: 20_000, interval: 100 });

describe('K3 event path', () => {
  it('two worker processes send 200 deliveries with no duplicates', async () => {
    const { url, seen } = await receiver();
    const { id } = await endpoint(url);
    const workers = [0, 1].map(() => startProcess('worker-process.ts', env));
    cleanups.push(() => workers.forEach((w) => w.kill()));
    await Promise.all(workers.map((w) => w.ready));
    // Due in the future, so both relays start on a full queue.
    const nextAttemptAt = new Date(Date.now() + 2_000);
    for (let i = 0; i < 200; i++)
      await mongo.delivery.create({
        data: { ...pending(id), nextAttemptAt },
      });
    await until(() =>
      mongo.delivery.count({ where: { status: 'delivered' } }),
    ).toBe(200);
    await wait(1_000); // a late duplicate would arrive now
    const sent = await Promise.all(workers.map((w) => w.result<number>()));
    console.log(`sends per worker process: ${sent.join(' + ')}`);
    expect(sent[0]).toBeGreaterThan(0);
    expect(sent[1]).toBeGreaterThan(0);
    expect(sent[0] + sent[1]).toBe(200);
    expect(seen).toHaveLength(200);
    expect(new Set(seen.map((s) => s.headers['webhook-id'])).size).toBe(200);
  }, 60_000);

  // Many claimers on few rows: more contention than the two-process test above.
  it('gives each delivery to one claimer only', async () => {
    const { id } = await endpoint('https://93.184.216.34/hook'); // never sent
    for (let i = 0; i < 100; i++)
      await mongo.delivery.create({ data: pending(id) });
    const repository = new DeliveriesPrismaRepository(MONGO_URL);
    cleanups.push(() => repository.onApplicationShutdown());
    const claimed: string[] = [];
    await Promise.all(
      Array.from({ length: 20 }, async () => {
        for (;;) {
          const next = await repository.claimOne(new Date(), 60_000);
          if (!next) return;
          claimed.push(next.id);
        }
      }),
    );
    expect(claimed).toHaveLength(100);
    expect(new Set(claimed).size).toBe(100);
  });

  it('delivers an outbox event, and a failed OutboxEvent insert rolls back the row', async () => {
    const { url, seen } = await receiver();
    await endpoint(url, ['probe.created']);
    await endpoint(`${url}/other`, []); // not subscribed
    const stale = new Queue(SCHEDULE_QUEUE, { connection: redis });
    await stale.upsertJobScheduler('removed-feature', { every: 60_000 });
    worker({ allowIps, catalog: probeCatalog });
    const jobs = stack.api.get(Jobs);
    await jobs.start(stack.api, REDIS_URL, [relayOutboxJob]);
    cleanups.push(() => jobs.beforeApplicationShutdown());
    // A scheduler with no job in the code is removed at boot.
    expect((await stale.getJobSchedulers()).map((s) => s.key)).toEqual([
      'relay-outbox-events',
    ]);

    const { client } = stack.db;
    await client.$executeRaw`CREATE TABLE "Probe" ("id" TEXT PRIMARY KEY)`;
    const write = (probeId: string) =>
      stack.db.transaction(async (tx) => {
        await tx.$executeRaw`INSERT INTO "Probe" ("id") VALUES (${probeId})`;
        await appendEvents(
          tx,
          [{ type: 'probe.created', data: { probeId, ownerId: aliceId } }],
          probeCatalog,
        );
      });
    await write('p1');
    await until(() => seen.length).toBe(1);
    expect(
      new Webhook(SECRET).verify(seen[0].body, seen[0].headers),
    ).toMatchObject({
      type: 'probe.created',
      data: { probeId: 'p1', ownerId: aliceId },
    });

    await client.$executeRaw`CREATE TRIGGER "fail_outbox" BEFORE INSERT ON "OutboxEvent"
      BEGIN SELECT RAISE(ABORT, 'forced'); END`;
    await expect(write('p2')).rejects.toThrow('forced');
    expect(await client.$queryRaw`SELECT "id" FROM "Probe"`).toEqual([
      { id: 'p1' },
    ]);
    await client.$executeRaw`DROP TRIGGER "fail_outbox"`;
    await wait(1_500);
    expect(seen).toHaveLength(1);
    await stale.close();
  });

  it('signs a webhook.test delivery that verifies, and fails after one changed byte', async () => {
    const { url, seen } = await receiver();
    const { id } = await endpoint(url);
    const bob = await signUp(stack.api, 'other@example.test');
    const path = `/api/v1/webhook-endpoints/${id}/test`;
    expect((await bob.post(path)).status).toBe(404);
    worker({ allowIps });
    const response = await alice.post(path);
    expect(response.status).toBe(202);
    await until(() => seen.length).toBe(1);
    const { body, headers } = seen[0];
    expect(headers['webhook-id']).toBe(response.body?.webhookId);
    expect(new Webhook(SECRET).verify(body, headers)).toMatchObject({
      type: 'webhook.test',
      data: { endpointId: id },
    });
    // K5: the delivered bytes match the documented `webhooks` entry.
    const openapi = JSON.parse(
      readFileSync(
        new URL('../../../apps/api/openapi.json', import.meta.url),
        'utf8',
      ),
    );
    const ajv = new Ajv2020();
    addFormats.default(ajv);
    const validate = ajv.compile(
      openapi.webhooks['webhook.test'].post.requestBody.content[
        'application/json'
      ].schema,
    );
    const payload = JSON.parse(body);
    validate(payload);
    expect(validate.errors).toBeNull();
    expect(validate({ ...payload, data: { endpointId: id } })).toBe(false);
    const changed = body.replace('webhook.test', 'webhook.tesT');
    expect(() => new Webhook(SECRET).verify(changed, headers)).toThrow(
      'No matching signature',
    );
  });

  it('refuses a second webhook.test while one is pending', async () => {
    const { url, seen } = await receiver();
    const { id } = await endpoint(url);
    const path = `/api/v1/webhook-endpoints/${id}/test`;
    const first = await alice.post(path);
    expect(first.status).toBe(202);
    expect((await alice.post(path)).status).toBe(409);
    worker({ allowIps });
    const webhookId = first.body?.webhookId as string;
    await until(
      async () =>
        (await mongo.delivery.findUnique({ where: { webhookId } }))?.status,
    ).toBe('delivered');
    expect((await alice.post(path)).status).toBe(202);
    await until(() => seen.length).toBe(2);
  });

  it('retries a receiver that is down, with one webhook-id and new timestamps', async () => {
    const { url, seen } = await receiver((n) => (n <= 3 ? 'drop' : 200));
    const { id } = await endpoint(url);
    // More than 1 s apart: webhook-timestamp is in seconds.
    worker({ allowIps, schedule: [0, 1_100, 1_100, 1_100, 1_100] });
    const { webhookId } = await mongo.delivery.create({ data: pending(id) });
    await until(
      async () =>
        (await mongo.delivery.findUnique({ where: { webhookId } }))?.status,
    ).toBe('delivered');
    expect(seen).toHaveLength(4);
    expect(new Set(seen.map((s) => s.headers['webhook-id']))).toEqual(
      new Set([webhookId]),
    );
    expect(new Set(seen.map((s) => s.headers['webhook-timestamp'])).size).toBe(
      4,
    );
    const row = await mongo.delivery.findUnique({ where: { webhookId } });
    expect(row?.attempts).toBe(4);
    expect(row?.attemptLog).toHaveLength(4);
  });

  it('gives a failed test delivery one attempt, then allows a new test', async () => {
    const { url, seen } = await receiver(() => 500);
    const { id } = await endpoint(url);
    worker({ allowIps, schedule: [0, 100, 100] });
    const path = `/api/v1/webhook-endpoints/${id}/test`;
    const webhookId = (await alice.post(path)).body?.webhookId as string;
    await until(
      async () =>
        (await mongo.delivery.findUnique({ where: { webhookId } }))?.status,
    ).toBe('dead');
    await wait(500);
    expect(seen).toHaveLength(1);
    const row = await mongo.delivery.findUnique({ where: { webhookId } });
    expect(row?.attempts).toBe(1);
    expect((await alice.post(path)).status).toBe(202);
  });

  it('deletes finished deliveries past the retention, and keeps the rest', async () => {
    const { id } = await endpoint('https://93.184.216.34/hook'); // never sent
    const old = new Date(Date.now() - 31 * 86_400_000);
    const recent = new Date(Date.now() - 29 * 86_400_000);
    const nextAttemptAt = new Date(Date.now() + 3_600_000);
    const row = async (status: string, createdAt: Date) =>
      (
        await mongo.delivery.create({
          data: { ...pending(id), status, createdAt, nextAttemptAt },
        })
      ).id;
    await row('delivered', old);
    await row('dead', old);
    const kept = [
      await row('pending', old),
      await row('delivered', recent),
      await row('dead', recent),
    ];
    worker({});
    await until(() => mongo.delivery.count()).toBe(3);
    const left = await mongo.delivery.findMany({ select: { id: true } });
    expect(left.map((d) => d.id).sort()).toEqual(kept.sort());
  });

  it('logs a job that failed its last attempt, with its name and id', async () => {
    const log = vi.spyOn(console, 'error');
    cleanups.push(() => log.mockRestore());
    worker({});
    const queue = new Queue('fan-out-event', { connection: redis });
    cleanups.push(() => queue.close());
    await queue.add('fan-out-event', {}, { jobId: 'bad-fan-out', attempts: 2 });
    await until(() => log.mock.calls.join('\n')).toContain(
      'job fan-out-event bad-fan-out failed for good',
    );
    const lines = log.mock.calls.map((c) => String(c[0]));
    const first = lines.findIndex((l) => l.includes('bad-fan-out failed:'));
    const last = lines.findIndex((l) =>
      l.includes('bad-fan-out failed for good'),
    );
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(last);

    const jobs = stack.api.get(Jobs);
    const { logger } = jobs as unknown as {
      logger: { error(message: string): void };
    };
    const apiLog = vi.spyOn(logger, 'error');
    cleanups.push(() => apiLog.mockRestore());
    await jobs.start(stack.api, REDIS_URL, [
      {
        name: 'always-fails',
        every: 60_000,
        run: () => Promise.reject(new Error('forced')),
      },
    ]);
    cleanups.push(() => jobs.beforeApplicationShutdown());
    await until(() => apiLog.mock.calls.join('\n')).toMatch(
      /job always-fails \S+ failed for good: forced/,
    );
  });

  it('marks a 410 dead after 1 attempt and disables the endpoint', async () => {
    const { url, seen } = await receiver(() => 410);
    const { id } = await endpoint(url);
    worker({ allowIps, schedule: [0, 100, 100] });
    const { webhookId } = await mongo.delivery.create({ data: pending(id) });
    await until(
      async () =>
        (await mongo.delivery.findUnique({ where: { webhookId } }))?.status,
    ).toBe('dead');
    await wait(500);
    expect(seen).toHaveLength(1);
    const after = await mongo.webhookEndpoint.findUnique({ where: { id } });
    expect(after?.active).toBe(false);
    expect(after?.disabledAt).toBeInstanceOf(Date);
    expect(
      (await alice.post(`/api/v1/webhook-endpoints/${id}/test`)).status,
    ).toBe(409);
  });

  it('refuses the 16 attack URLs when they are forced into a send', async () => {
    const canary = await startCanary();
    cleanups.push(canary.close);
    const expected = new Map<string, string>();
    for (const [url, code, skip] of attacks) {
      if (skip) continue;
      // As given, an http URL stops at the scheme rule. The https form reaches the address rules.
      if (url.startsWith('http:')) expected.set(url, 'scheme');
      expected.set(url.replace(/^http:/, 'https:'), code);
    }
    const urls = new Map<string, string>();
    for (const url of expected.keys()) {
      const { id } = await endpoint(url);
      urls.set(id, url);
      await mongo.delivery.create({ data: pending(id) });
    }
    worker({ schedule: [0, 3_600_000] }); // no test seam
    await until(() => mongo.delivery.count({ where: { attempts: 1 } })).toBe(
      expected.size,
    );
    for (const row of await mongo.delivery.findMany()) {
      const url = urls.get(row.endpointId)!;
      expect(row.attemptLog, url).toMatchObject([
        { statusCode: null, error: expected.get(url) },
      ]);
    }
    expect(canary.hits).toBe(0);
  });

  it('two api relays on one SQLite file claim 200 rows once each', async () => {
    const { client } = stack.db;
    await client.outboxEvent.deleteMany();
    await stack.db.transaction((tx) =>
      appendEvents(
        tx,
        Array.from({ length: 200 }, (_, i) => ({
          type: 'probe.created',
          data: { probeId: `relay-${i}`, ownerId: aliceId },
        })),
        probeCatalog,
      ),
    );
    const relays = [0, 1].map(() =>
      startProcess('relay-process.ts', {
        DATABASE_URL: stack.databaseUrl,
        REDIS_URL,
      }),
    );
    cleanups.push(() => relays.forEach((r) => r.kill()));
    await Promise.all(relays.map((r) => r.ready));
    const [a, b] = await Promise.all(relays.map((r) => r.result<string[]>()));
    console.log(`claims per relay process: ${a.length} + ${b.length}`);
    expect(a.length).toBeGreaterThan(0);
    expect(b.length).toBeGreaterThan(0);
    expect(a.length + b.length).toBe(200);
    expect(new Set([...a, ...b]).size).toBe(200);
    expect(
      await client.outboxEvent.count({ where: { status: 'handed_off' } }),
    ).toBe(200);
  }, 60_000);
});
