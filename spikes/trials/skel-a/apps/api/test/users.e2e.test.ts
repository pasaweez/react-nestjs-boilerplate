import { expect, it } from 'vitest';
import { createDb } from '@rnb/db';
import { buildApp } from '../src/app';

it('POST /users then GET /users/:id', async () => {
  const app = buildApp(createDb());
  const created = await app.inject({ method: 'POST', url: '/users', payload: { name: 'Ann' } });
  expect(created.statusCode).toBe(201);
  const { id } = created.json();
  const got = await app.inject({ method: 'GET', url: `/users/${id}` });
  expect(got.json()).toEqual({ id, name: 'Ann' });
  expect((await app.inject({ method: 'GET', url: '/users/999' })).statusCode).toBe(404);
});
