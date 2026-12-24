import { expect, it } from 'vitest';
import { sql } from 'kysely';
import { makeHarness } from './adapter';
import { seed } from './seed';

const bearer = (id: number) => ({ authorization: `Bearer ${id}` });
const list = (body: any): any[] => (Array.isArray(body) ? body : (Object.values(body).find(Array.isArray) as any[]) ?? []);

async function setup() {
  const h = await makeHarness();
  await seed(h.db);
  const now = new Date().toISOString();
  await sql`insert into alerts (areaId, quakeId, createdAt) values (1, 1, ${now}), (1, 2, ${now}), (2, 1, ${now})`.execute(h.db);
  return h;
}

it('T1 owner gets the alerts of the area', async () => {
  const h = await setup();
  const res = await h.inject({ method: 'GET', url: '/areas/1/alerts', headers: bearer(1) });
  expect(res.statusCode).toBe(200);
  const rows = list(res.json());
  expect(rows).toHaveLength(2);
  expect(rows.every((r) => r.areaId === 1)).toBe(true);
});

it('T1 empty list for an owned area without alerts', async () => {
  const h = await setup();
  const res = await h.inject({ method: 'GET', url: '/areas/3/alerts', headers: bearer(1) });
  expect(res.statusCode).toBe(200);
  expect(list(res.json())).toHaveLength(0);
});

it('T1 404 when the caller does not own the area', async () => {
  const h = await setup();
  expect((await h.inject({ method: 'GET', url: '/areas/1/alerts', headers: bearer(2) })).statusCode).toBe(404);
});

it('T1 404 for a missing area', async () => {
  const h = await setup();
  expect((await h.inject({ method: 'GET', url: '/areas/999/alerts', headers: bearer(1) })).statusCode).toBe(404);
});

it('T1 no token is rejected', async () => {
  const h = await setup();
  expect([401, 404]).toContain((await h.inject({ method: 'GET', url: '/areas/1/alerts' })).statusCode);
});
