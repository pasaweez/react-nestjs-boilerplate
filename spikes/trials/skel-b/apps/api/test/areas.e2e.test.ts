import { expect, it } from 'vitest';
import { createDb } from '@rnb/db';
import { buildApp } from '../src/app';

it('areas need a token and are listed per user', async () => {
  const app = buildApp(createDb());
  const ann = (await app.inject({ method: 'POST', url: '/users', payload: { name: 'Ann' } })).json();
  const bob = (await app.inject({ method: 'POST', url: '/users', payload: { name: 'Bob' } })).json();
  expect((await app.inject({ method: 'GET', url: '/areas' })).statusCode).toBe(401);
  const auth = { authorization: `Bearer ${ann.id}` };
  const made = await app.inject({ method: 'POST', url: '/areas', headers: auth, payload: { name: 'Tokyo', minMagnitude: 4.5 } });
  expect(made.statusCode).toBe(201);
  expect((await app.inject({ method: 'GET', url: '/areas', headers: auth })).json()).toHaveLength(1);
  expect((await app.inject({ method: 'GET', url: '/areas', headers: { authorization: `Bearer ${bob.id}` } })).json()).toHaveLength(0);
});
