import { expect, it } from 'vitest';
import { createDb, createRepos } from '../index';

it('creates and gets a user', async () => {
  const repos = createRepos(createDb());
  const user = await repos.users.create('Ann');
  expect(await repos.users.get(user.id)).toEqual({ id: user.id, name: 'Ann' });
  expect(await repos.users.get(999)).toBeUndefined();
});
