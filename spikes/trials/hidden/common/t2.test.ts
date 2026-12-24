import { expect, it } from 'vitest';
import { makeHarness } from './adapter';
import { alertRows, seed } from './seed';

it('T2 send-alert records one row and is idempotent by (areaId, quakeId)', async () => {
  const h = await makeHarness();
  await seed(h.db);
  await h.runJob('send-alert', { areaId: 1, quakeId: 1 });
  expect(await alertRows(h.db, 1, 1)).toBe(1);
  await h.runJob('send-alert', { areaId: 1, quakeId: 1 });
  await h.runJob('send-alert', { areaId: 1, quakeId: 1 });
  expect(await alertRows(h.db, 1, 1)).toBe(1);
});

it('T2 different quake or area gets its own row', async () => {
  const h = await makeHarness();
  await seed(h.db);
  await h.runJob('send-alert', { areaId: 1, quakeId: 1 });
  await h.runJob('send-alert', { areaId: 1, quakeId: 2 });
  await h.runJob('send-alert', { areaId: 2, quakeId: 1 });
  expect(await alertRows(h.db, 1, 1)).toBe(1);
  expect(await alertRows(h.db, 1, 2)).toBe(1);
  expect(await alertRows(h.db, 2, 1)).toBe(1);
});
