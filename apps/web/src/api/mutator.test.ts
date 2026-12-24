import { expect, it } from 'vitest';
import { ApiError } from './mutator.ts';

it('shows the message of an API error, also a list of field errors', () => {
  expect(new ApiError(409, { message: 'At most 500 tasks' }).message).toBe(
    'At most 500 tasks',
  );
  expect(new ApiError(400, { message: ['title: a', 'dueAt: b'] }).message).toBe(
    'title: a. dueAt: b',
  );
  expect(new ApiError(500, undefined).message).toBe(
    'API request failed with status 500',
  );
});
