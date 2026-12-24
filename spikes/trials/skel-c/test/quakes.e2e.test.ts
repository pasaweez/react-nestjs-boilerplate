import { expect, it } from 'vitest';
import { QuakesRepository } from '../src/quakes/quakes.repository';
import { createApp } from './create-app';

it('GET /quakes lists recent quakes', async () => {
  const app = await createApp();
  await app.get(QuakesRepository).insert({ magnitude: 5.1, place: 'Chile', time: 10 });
  const res = await app.inject({ method: 'GET', url: '/quakes' });
  expect(res.statusCode).toBe(200);
  expect(res.json()[0].place).toBe('Chile');
  await app.close();
});
