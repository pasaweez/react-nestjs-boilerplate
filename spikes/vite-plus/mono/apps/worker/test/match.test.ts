import { describe, it, expect } from 'vitest';
import { matchQuake } from '../src/match.js';
import { createRepo } from '@rnb/db';

describe('matchQuake', () => {
  it('matches an area in range and above magnitude', async () => {
    const repo = await createRepo('sqlite', ':memory:');
    await repo.addArea({
      name: 'A',
      lat: 0,
      lon: 0,
      radiusKm: 50,
      minMagnitude: 4,
    });
    expect(
      await matchQuake(repo, {
        id: 'q',
        place: 'p',
        mag: 5,
        lat: 0.1,
        lon: 0.1,
        time: 1,
      }),
    ).toEqual(['1']);
    expect(
      await matchQuake(repo, {
        id: 'q',
        place: 'p',
        mag: 3,
        lat: 0.1,
        lon: 0.1,
        time: 1,
      }),
    ).toEqual([]);
  });
});
