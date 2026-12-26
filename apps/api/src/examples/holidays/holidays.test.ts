import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client, startTestApp } from '../../testing.ts';
import { LIMIT, WINDOW_MS } from './holidays.module.ts';
import { HolidaysService } from './holidays.service.ts';

const HOUR = 3_600_000;
const day = (date: string, text: string, nationwide = true) => ({
  startDate: date,
  endDate: date,
  name: [{ language: 'EN', text }],
  nationwide,
});
const FIXTURE = [
  day('2027-01-01', "New Year's Day"),
  day('2027-01-06', 'Epiphany', false),
  { ...day('2027-12-25', 'Christmas'), endDate: '2027-12-26' },
];

/** The fake OpenHolidays API. */
let calls: URL[];
let answer: { status: number; body: unknown; hang?: boolean };
let url: string;
let stop: () => void;
beforeEach(async () => {
  calls = [];
  answer = { status: 200, body: FIXTURE };
  const server = createServer((req, res) => {
    calls.push(new URL(req.url!, 'http://fake'));
    if (answer.hang) return;
    res.writeHead(answer.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(answer.body));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  stop = () => {
    server.closeAllConnections();
    server.close();
  };
});
afterEach(() => {
  stop();
  vi.unstubAllEnvs();
});

describe('E2 holidays: the external API', () => {
  let now: number;
  const service = () => {
    now = Date.parse('2027-01-01T00:00:00Z');
    return new HolidaysService({ url, country: 'DE' }, () => now);
  };

  it('keeps nationwide holidays, and asks once a day', async () => {
    const holidays = service();
    const first = await holidays.list(2027);
    expect(first.holidays).toEqual([
      {
        startDate: '2027-01-01',
        endDate: '2027-01-01',
        name: "New Year's Day",
      },
      { startDate: '2027-12-25', endDate: '2027-12-26', name: 'Christmas' },
    ]);
    expect(first.stale).toBe(false);
    expect(Object.fromEntries(calls[0].searchParams)).toEqual({
      countryIsoCode: 'DE',
      languageIsoCode: 'EN',
      validFrom: '2027-01-01',
      validTo: '2027-12-31',
    });
    now += 23 * HOUR;
    await holidays.list(2027);
    expect(calls).toHaveLength(1);
  });

  it('Cold cache under a burst: one upstream call', async () => {
    const holidays = service();
    await Promise.all(Array.from({ length: 100 }, () => holidays.list(2027)));
    expect(calls).toHaveLength(1);
  });

  it('Upstream down, cached value served', async () => {
    const holidays = service();
    await holidays.list(2027);
    answer = { status: 503, body: {} };
    now += 26 * HOUR;
    // Served at once: before the failing upstream has had its three attempts.
    const [old] = await Promise.all([holidays.list(2027), holidays.list(2027)]);
    expect(calls.length).toBeLessThan(4);
    expect(old).toMatchObject({
      stale: true,
      fetchedAt: '2027-01-01T00:00:00.000Z',
    });
    expect(old.holidays).toHaveLength(2);
    // Three attempts, then none for 30 s.
    await vi.waitFor(() => expect(calls).toHaveLength(4), 5_000);
    await new Promise((done) => setTimeout(done, 50));
    now += 29_000;
    await holidays.list(2027);
    // The upstream is down for every year.
    await expect(holidays.list(2028)).rejects.toMatchObject({ status: 503 });
    await new Promise((done) => setTimeout(done, 50));
    expect(calls).toHaveLength(4);

    // An empty answer does not replace a good list.
    answer = { status: 200, body: [] };
    now += 2_000;
    await holidays.list(2027);
    await vi.waitFor(() => expect(calls).toHaveLength(5));
    await new Promise((done) => setTimeout(done, 50));
    expect((await holidays.list(2027)).holidays).toHaveLength(2);

    answer = { status: 200, body: FIXTURE };
    now += 31_000;
    await vi.waitFor(async () =>
      expect((await holidays.list(2027)).stale).toBe(false),
    );
  }, 15_000);

  it.each([
    ['an error', { status: 500, body: {} }, 3],
    ['a wrong shape', { status: 200, body: [{ nope: true }] }, 1],
  ])('answers 503 on %s with no cache', async (_, bad, attempts) => {
    answer = bad;
    const holidays = service();
    await expect(holidays.list(2027)).rejects.toMatchObject({ status: 503 });
    await expect(holidays.list(2027)).rejects.toMatchObject({ status: 503 });
    expect(calls).toHaveLength(attempts);
  });

  it('gives up on an upstream that never answers', async () => {
    answer = { status: 200, body: [], hang: true };
    const started = Date.now();
    await expect(service().list(2027)).rejects.toMatchObject({ status: 503 });
    expect(Date.now() - started).toBeLessThan(9_000);
    expect(calls).toHaveLength(3);
  }, 15_000);
});

describe('E2 holidays: the public route', () => {
  const start = (env = {}) => {
    vi.stubEnv('HOLIDAYS_API_URL', url);
    return startTestApp({ env });
  };
  const send = async (
    test: Awaited<ReturnType<typeof start>>,
    count: number,
  ) => {
    const responses = [];
    for (let i = 0; i < count; i++)
      responses.push(
        await new Client(test.app).send(
          'GET',
          '/api/v1/public/holidays?year=2027',
          undefined,
          { 'x-forwarded-for': `198.51.100.${i}` },
        ),
      );
    return responses;
  };

  it('needs no session, and refuses a year out of range', async () => {
    const test = await start();
    const client = new Client(test.app);
    const ok = await client.get('/api/v1/public/holidays?year=2027');
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ country: 'DE', year: 2027 });
    for (const query of ['', '?year=1999', '?year=2101', '?year=x'])
      expect(
        (await client.get(`/api/v1/public/holidays${query}`)).status,
        query,
      ).toBe(400);
    await test.close();
  }, 60_000);

  it('is under B/api/v1/public', async () => {
    const test = await start({ BASE_PATH: '/shop' });
    const ok = await new Client(test.app).get(
      '/shop/api/v1/public/holidays?year=2027',
    );
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ country: 'DE', year: 2027 });
    await test.close();
  }, 60_000);

  it('limits by socket address: X-Forwarded-For does not bypass it', async () => {
    const test = await start();
    const responses = await send(test, LIMIT + 5);
    expect(responses.map(({ status }) => status)).toEqual([
      ...Array<number>(LIMIT).fill(200),
      ...Array<number>(5).fill(429),
    ]);
    const wait = Number(responses.at(-1)!.headers['retry-after']);
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(WINDOW_MS / 1_000);
    // Only this route has the limit.
    expect((await new Client(test.app).get('/health')).status).toBe(200);
    await test.close();
  }, 60_000);

  it('behind a trusted proxy each client has its own count', async () => {
    const test = await start({ TRUST_PROXY: '127.0.0.1' });
    const responses = await send(test, LIMIT + 5);
    expect(new Set(responses.map(({ status }) => status))).toEqual(
      new Set([200]),
    );
    await test.close();
  }, 60_000);
});
