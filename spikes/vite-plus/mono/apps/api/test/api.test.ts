import { buildApp } from '../src/app.js';
import { freshRepo } from './repo.js';
import type { Repo } from '@rnb/db';

let repo: Repo;
let app: ReturnType<typeof buildApp>;
const H = {
  authorization: 'Bearer demo-token',
  'content-type': 'application/json',
};
const area = {
  name: 'Tokyo',
  lat: 35.6,
  lon: 139.7,
  radiusKm: 100,
  minMagnitude: 4,
};
const post = (
  path: string,
  body: unknown,
  headers: Record<string, string> = H,
) =>
  app.request(path, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

beforeEach(async () => {
  repo = await freshRepo();
  app = buildApp(repo);
});
afterEach(async () => {
  await repo.close();
});

const q = (id: string, mag: number, time: number) => ({
  id,
  place: `P${id}`,
  mag,
  lat: 1,
  lon: 2,
  time,
});

describe('GET /quakes', () => {
  it('returns an empty list', async () => {
    const r = await app.request('/quakes');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual([]);
  });
  it('returns a seeded quake', async () => {
    await repo.insertQuake(q('a', 5, 1));
    expect(await (await app.request('/quakes')).json()).toEqual([q('a', 5, 1)]);
  });
  it('sorts newest first', async () => {
    await repo.insertQuake(q('a', 5, 1));
    await repo.insertQuake(q('b', 5, 2));
    const j = (await (await app.request('/quakes')).json()) as Array<{
      id: string;
    }>;
    expect(j.map((x) => x.id)).toEqual(['b', 'a']);
  });
  it('filters by minMag', async () => {
    await repo.insertQuake(q('a', 3, 1));
    await repo.insertQuake(q('b', 6, 2));
    const j = (await (
      await app.request('/quakes?minMag=4')
    ).json()) as unknown[];
    expect(j).toHaveLength(1);
  });
  it('caps at 50', async () => {
    for (let i = 0; i < 55; i++) await repo.insertQuake(q(`k${i}`, 5, i));
    expect(await (await app.request('/quakes')).json()).toHaveLength(50);
  });
  it('rejects minMag=abc', async () => {
    expect((await app.request('/quakes?minMag=abc')).status).toBe(400);
  });
  it('rejects minMag=11', async () => {
    expect((await app.request('/quakes?minMag=11')).status).toBe(400);
  });
  it('rejects minMag=-1', async () => {
    expect((await app.request('/quakes?minMag=-1')).status).toBe(400);
  });
});

describe('POST /login', () => {
  it('returns a token', async () => {
    const r = await post(
      '/login',
      { email: 'a@b.c', password: 'demo' },
      { 'content-type': 'application/json' },
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ token: 'demo-token' });
  });
  it('401 on wrong password', async () => {
    expect(
      (await post('/login', { email: 'a@b.c', password: 'x' })).status,
    ).toBe(401);
  });
  it('400 on missing email', async () => {
    expect((await post('/login', { password: 'demo' })).status).toBe(400);
  });
  it('400 on bad json', async () => {
    expect((await post('/login', '{nope')).status).toBe(400);
  });
});

describe('/areas', () => {
  it('401 without token', async () => {
    expect((await app.request('/areas')).status).toBe(401);
  });
  it('401 with wrong token', async () => {
    expect(
      (await app.request('/areas', { headers: { authorization: 'Bearer x' } }))
        .status,
    ).toBe(401);
  });
  it('lists nothing at first', async () => {
    expect(await (await app.request('/areas', { headers: H })).json()).toEqual(
      [],
    );
  });
  it('creates an area', async () => {
    const r = await post('/areas', area);
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject(area);
  });
  it('lists the created area', async () => {
    await post('/areas', area);
    const j = (await (
      await app.request('/areas', { headers: H })
    ).json()) as unknown[];
    expect(j).toHaveLength(1);
  });
  it('400 on empty name', async () => {
    expect((await post('/areas', { ...area, name: '' })).status).toBe(400);
  });
  it('400 on lat 200', async () => {
    expect((await post('/areas', { ...area, lat: 200 })).status).toBe(400);
  });
  it('400 on missing field', async () => {
    const { radiusKm: _r, ...rest } = area;
    expect((await post('/areas', rest)).status).toBe(400);
  });
});
