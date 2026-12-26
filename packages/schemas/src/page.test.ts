import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor } from './page.ts';

describe('cursor', () => {
  it('keeps the time to the millisecond and the id', () => {
    const cursor = encodeCursor({
      createdAt: new Date('2030-01-01T00:00:00.123Z'),
      id: 'abc',
    });
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(cursor)).toEqual({
      createdAt: new Date('2030-01-01T00:00:00.123Z'),
      id: 'abc',
    });
  });
});
