import { expect, it } from 'vitest';
import { createDb, createRepos } from '@rnb/db';
import { createQuakesService } from './quakes.service';

it('lists recent quakes, newest first, respecting the limit', async () => {
  const repos = createRepos(createDb());
  for (let i = 1; i <= 3; i++) await repos.quakes.insert({ magnitude: 4, place: `q${i}`, time: i });
  const list = await createQuakesService(repos.quakes).listRecent(2);
  expect(list.map((q) => q.place)).toEqual(['q3', 'q2']);
});
