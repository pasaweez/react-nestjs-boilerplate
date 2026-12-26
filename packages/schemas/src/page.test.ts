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

  it.each([
    ['not base64url', '***'],
    ['text without a date', 'garbage'],
    ['a date that is not one', 'x abc'],
    ['30 February', '2030-02-30T00:00:00.000Z abc'],
    ['year 10000', '+010000-01-01T00:00:00.000Z abc'],
    ['an empty id', '2030-01-01T00:00:00.000Z '],
  ])('refuses %s', (_name, text) => {
    const cursor =
      text === '***' ? text : Buffer.from(text).toString('base64url');
    expect(decodeCursor(cursor)).toBeNull();
  });

  it('refuses a cursor with padding', () => {
    // 2030-01-01T00:00:00.000Z abcd
    const cursor = 'MjAzMC0wMS0wMVQwMDowMDowMC4wMDBaIGFiY2Q';
    expect(decodeCursor(cursor)).not.toBeNull();
    expect(decodeCursor(`${cursor}=`)).toBeNull();
  });
});
