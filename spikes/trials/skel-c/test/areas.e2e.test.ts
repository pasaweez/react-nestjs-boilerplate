import { expect, it } from 'vitest';
import { createApp } from './create-app';

it('areas need a token and are listed per user', async () => {
  const app = await createApp();
  const ann = (await app.inject({ method: 'POST', url: '/users', payload: { name: 'Ann' } })).json();
  const bob = (await app.inject({ method: 'POST', url: '/users', payload: { name: 'Bob' } })).json();
  expect((await app.inject({ method: 'GET', url: '/areas' })).statusCode).toBe(401);
  const auth = { authorization: `Bearer ${ann.id}` };
  const made = await app.inject({ method: 'POST', url: '/areas', headers: auth, payload: { name: 'Tokyo', minMagnitude: 4.5 } });
  expect(made.statusCode).toBe(201);
  expect((await app.inject({ method: 'GET', url: '/areas', headers: auth })).json()).toHaveLength(1);
  expect((await app.inject({ method: 'GET', url: '/areas', headers: { authorization: `Bearer ${bob.id}` } })).json()).toHaveLength(0);
  await app.close();
});
