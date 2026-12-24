import { expect, it } from 'vitest';
import { createApp } from './create-app';

it('POST /users then GET /users/:id', async () => {
  const app = await createApp();
  const created = await app.inject({ method: 'POST', url: '/users', payload: { name: 'Ann' } });
  expect(created.statusCode).toBe(201);
  const { id } = created.json();
  expect((await app.inject({ method: 'GET', url: `/users/${id}` })).json()).toEqual({ id, name: 'Ann' });
  expect((await app.inject({ method: 'GET', url: '/users/999' })).statusCode).toBe(404);
  await app.close();
});
