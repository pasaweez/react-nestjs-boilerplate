import { expect, it } from 'vitest';
import { makeHarness } from './adapter';
import { seed } from './seed';

it('T3 quake equal to the area minimum is matched, stronger minimum is not', async () => {
  const h = await makeHarness();
  await seed(h.db);
  const res = await h.runJob('match-quake', { quakeId: 1 }); // magnitude 4.5
  const ids: number[] = [...res.matchedAreaIds].sort();
  expect(ids).toEqual([1, 3]); // minimums 4 and 4.5; areas with 5 are not matched
});

it('T3 magnitude 6 matches every area', async () => {
  const h = await makeHarness();
  await seed(h.db);
  const res = await h.runJob('match-quake', { quakeId: 2 });
  expect([...res.matchedAreaIds].sort()).toEqual([1, 2, 3, 4]);
});
