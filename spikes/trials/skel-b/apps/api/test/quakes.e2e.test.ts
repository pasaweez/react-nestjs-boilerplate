import { expect, it } from 'vitest';
import { createDb, createRepos } from '@rnb/db';
import { buildApp } from '../src/app';

it('GET /quakes lists recent quakes', async () => {
  const db = createDb();
  await createRepos(db).quakes.insert({ magnitude: 5.1, place: 'Chile', time: 10 });
  const res = await buildApp(db).inject({ method: 'GET', url: '/quakes' });
  expect(res.statusCode).toBe(200);
  expect(res.json()[0].place).toBe('Chile');
});
