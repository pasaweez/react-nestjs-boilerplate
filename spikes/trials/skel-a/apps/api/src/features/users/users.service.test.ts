import { expect, it } from 'vitest';
import { createDb, createRepos } from '@rnb/db';
import { createUsersService } from './users.service';

it('creates and gets a user', async () => {
  const service = createUsersService(createRepos(createDb()).users);
  const user = await service.create({ name: 'Ann' });
  expect(await service.get(user.id)).toEqual(user);
});
