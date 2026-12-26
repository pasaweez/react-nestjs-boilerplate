import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  signUp,
  startTestApp,
  type Client,
} from '../../../apps/api/src/testing.ts';
import { DeliveriesPrismaRepository } from '../../../apps/events/src/deliveries/deliveries.prisma-repository.ts';
import { PrismaClient } from '../../../apps/events/src/generated/client.ts';
import { attacks, startCanary } from './attacks.ts';
import { startStack } from './harness.ts';
import { MONGO_URL } from './mongo.ts';

const BASE = '/api/v1/webhook-endpoints';
// A literal public address: no DNS needed, and nothing is ever sent to it in these tests.
const PUBLIC_URL = 'https://93.184.216.34/hook';

let stack: Awaited<ReturnType<typeof startStack>>;
let alice: Client;
let bob: Client;
let canary: Awaited<ReturnType<typeof startCanary>>;
beforeAll(async () => {
  canary = await startCanary();
  stack = await startStack();
  alice = await signUp(stack.api, 'alice@example.test');
  bob = await signUp(stack.api, 'bob@example.test');
}, 60_000);
afterAll(async () => {
  canary.close();
  await stack.close();
  // The files share one database, and a worker in the next file would send what is left here.
  const mongo = new PrismaClient({ datasourceUrl: MONGO_URL });
  await mongo.webhookEndpoint.deleteMany(); // cascades to deliveries
  await mongo.$disconnect();
});

const create = (who: Client, url: string, eventTypes: string[] = []) =>
  who.post(BASE, { url, eventTypes });
const remove = (who: Client, id: unknown) =>
  who.send('DELETE', `${BASE}/${id}`);

describe('K3 SSRF at registration', () => {
  it('has 16 attack URLs', () => {
    expect(attacks).toHaveLength(16);
  });

  for (const [url, code, skip] of attacks) {
    it.skipIf(skip)(`refuses ${url}`, async () => {
      const given = await create(alice, url);
      expect(given.status).toBe(400);
      // As given, most stop at the https rule. The https form reaches the address rules.
      const secure = await create(alice, url.replace(/^http:/, 'https:'));
      expect(secure.status).toBe(400);
      expect(secure.body?.message).toBe(`URL refused: ${code}`);
      expect(canary.hits).toBe(0);
      expect((await alice.get(BASE)).body).toEqual([]);
    });
  }
});

describe('endpoint CRUD through api', () => {
  it('shows the secret once and hides one owner from another', async () => {
    const created = await create(alice, PUBLIC_URL);
    expect(created.status).toBe(201);
    expect(created.body?.secret).toMatch(/^whsec_[A-Za-z0-9+/]{43}=$/);
    const id = created.body?.id;

    const read = await alice.get(`${BASE}/${id}`);
    expect(read.status).toBe(200);
    expect(read.body).toMatchObject({ id, url: PUBLIC_URL, active: true });
    expect(JSON.stringify(read.body)).not.toContain('whsec');
    expect(JSON.stringify((await alice.get(BASE)).body)).not.toContain('whsec');

    expect((await bob.get(BASE)).body).toEqual([]);
    expect((await bob.get(`${BASE}/${id}`)).status).toBe(404);
    expect((await remove(bob, id)).status).toBe(404);
    expect((await alice.get(`${BASE}/${id}`)).status).toBe(200);

    expect((await remove(alice, id)).status).toBe(204);
    expect((await alice.get(`${BASE}/${id}`)).status).toBe(404);
    expect((await remove(alice, id)).status).toBe(404);
  });

  it('answers 404 for an id that is not an ObjectId, path traversal included', async () => {
    for (const id of ['nope', '..%2F..%2Fhealth', '%2E%2E']) {
      expect((await alice.get(`${BASE}/${id}`)).status, id).toBe(404);
      expect((await remove(alice, id)).status, id).toBe(404);
    }
  });

  it('refuses an unknown event type, webhook.test and an ownerId in the body', async () => {
    for (const type of ['nope.happened', 'webhook.test'])
      expect((await create(alice, PUBLIC_URL, [type])).status).toBe(400);
    const spoofed = await alice.post(BASE, {
      url: PUBLIC_URL,
      eventTypes: [],
      ownerId: 'someone-else',
    });
    expect(spoofed.status).toBe(400);
    expect((await alice.get(BASE)).body).toEqual([]);
  });

  it('keeps at most 5 endpoints per owner, parallel creates included', async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++)
      statuses.push((await create(alice, PUBLIC_URL)).status);
    expect(statuses).toEqual([201, 201, 201, 201, 201, 409]);
    await Promise.all(
      Array.from({ length: 10 }, () => create(bob, PUBLIC_URL)),
    );
    expect(
      ((await bob.get(BASE)).body as unknown as unknown[]).length,
    ).toBeLessThanOrEqual(5);
  });

  it('lists deliveries newest first, for the owner only', async () => {
    const dave = await signUp(stack.api, 'dave@example.test');
    const id = (await create(dave, PUBLIC_URL)).body?.id as string;
    const url = `${BASE}/${id}/deliveries`;
    expect((await dave.get(url)).body).toEqual([]);

    // No worker runs here, so the rows stay pending and nothing is sent.
    const repository = new DeliveriesPrismaRepository(MONGO_URL);
    for (const eventType of ['first.event', 'second.event']) {
      await repository.insert({
        webhookId: `msg_${eventType}`,
        eventId: eventType,
        eventType,
        eventKey: eventType,
        endpointId: id,
        ownerId: 'unused',
        payload: { type: eventType, timestamp: '', data: {} },
      });
      await new Promise((done) => setTimeout(done, 5));
    }
    await repository.onApplicationShutdown();

    const listed = await dave.get(url);
    expect(listed.status).toBe(200);
    const rows = listed.body as unknown as Record<string, unknown>[];
    expect(rows.map((row) => row.eventType)).toEqual([
      'second.event',
      'first.event',
    ]);
    expect(rows[0]).toMatchObject({
      status: 'pending',
      attempts: 0,
      attemptLog: [],
      deliveredAt: null,
    });
    expect(rows[0]).not.toHaveProperty('payload');
    expect((await bob.get(url)).status).toBe(404);
  });

  it('logs one request with the same id in api and events', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const response = await alice.get(BASE);
    const id = response.headers['x-request-id'] as string;
    await vi.waitFor(() => {
      const lines = log.mock.calls.map(([line]) => String(line));
      expect(lines.filter((line) => line.includes(id))).toHaveLength(2);
    });
    log.mockRestore();
  });

  it('needs a session on api', async () => {
    const response = await stack.api.inject({ url: BASE });
    expect(response.statusCode).toBe(401);
  });

  it('answers 502, not 401, when events refuses or is down', async () => {
    const wrong = await startTestApp({
      env: {
        EVENTS_URL: await stack.events.getUrl(),
        INTERNAL_TOKEN: 'another-token-0123456789-abcdefghijkl',
      },
    });
    const carol = await signUp(wrong.app, 'carol@example.test');
    expect((await carol.get(BASE)).status).toBe(502);
    await wrong.close();
    await stack.events.close();
    expect((await alice.get(BASE)).status).toBe(502);
  });
});
