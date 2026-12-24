import { expect, it } from 'vitest';
import { createDb, createRepos } from '@rnb/db';
import { createAreasService } from './watch-areas.service';

it('lists only the owner areas', async () => {
  const repos = createRepos(createDb());
  const service = createAreasService(repos.watchAreas);
  const a = await repos.users.create('A');
  const b = await repos.users.create('B');
  await service.create(a.id, { name: 'Tokyo', minMagnitude: 4 });
  await service.create(b.id, { name: 'Lima', minMagnitude: 5 });
  expect((await service.listByUser(a.id)).map((x) => x.name)).toEqual(['Tokyo']);
});
