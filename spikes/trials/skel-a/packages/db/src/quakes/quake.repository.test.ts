import { expect, it } from 'vitest';
import { createDb, createRepos } from '../index';

it('lists the newest quakes first', async () => {
  const repos = createRepos(createDb());
  await repos.quakes.insert({ magnitude: 4, place: 'old', time: 1 });
  await repos.quakes.insert({ magnitude: 5, place: 'new', time: 2 });
  expect((await repos.quakes.listRecent(10)).map((q) => q.place)).toEqual(['new', 'old']);
});
