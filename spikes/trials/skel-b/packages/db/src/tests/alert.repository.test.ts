import { expect, it } from 'vitest';
import { createDb, createRepos } from '../index';

it('inserts and lists alerts by area', async () => {
  const repos = createRepos(createDb());
  await repos.alerts.insert(1, 10);
  await repos.alerts.insert(2, 10);
  expect((await repos.alerts.listByArea(1)).map((a) => a.quakeId)).toEqual([10]);
});
