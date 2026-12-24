import { expect, it } from 'vitest';
import { createDb, createRepos } from '../index';

it('lists areas by user', async () => {
  const repos = createRepos(createDb());
  const a = await repos.users.create('A');
  const b = await repos.users.create('B');
  await repos.watchAreas.create({ userId: a.id, name: 'Tokyo', minMagnitude: 4 });
  await repos.watchAreas.create({ userId: b.id, name: 'Lima', minMagnitude: 5 });
  expect((await repos.watchAreas.listByUser(a.id)).map((x) => x.name)).toEqual(['Tokyo']);
  expect(await repos.watchAreas.listAll()).toHaveLength(2);
});
