import { describe, it, expect } from 'vitest';
import { createRepo } from '../src/index.js';

describe('SqliteRepo', () => {
  it('stores and lists a quake and an area', async () => {
    const r = await createRepo('sqlite', ':memory:');
    await r.insertQuake({
      id: 'a',
      place: 'P',
      mag: 5,
      lat: 1,
      lon: 2,
      time: 3,
    });
    expect(await r.listQuakes(0)).toHaveLength(1);
    expect(
      (
        await r.addArea({
          name: 'n',
          lat: 0,
          lon: 0,
          radiusKm: 5,
          minMagnitude: 1,
        })
      ).id,
    ).toBe('1');
  });
});
