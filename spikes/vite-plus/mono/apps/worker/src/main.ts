import { createRepo } from '@rnb/db';
import { matchQuake } from './match.js';
const repo = await createRepo('sqlite', process.env.DB_URL ?? 'worker.sqlite');
console.log(
  await matchQuake(repo, {
    id: 'x',
    place: 'p',
    mag: 5,
    lat: 0,
    lon: 0,
    time: 0,
  }),
);
await repo.close();
