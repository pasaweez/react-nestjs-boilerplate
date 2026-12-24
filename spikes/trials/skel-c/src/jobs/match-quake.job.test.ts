import { describe, expect, it } from 'vitest';
import type { Quake } from '../quakes/quakes.entity';
import type { WatchArea } from '../watch-areas/watch-areas.entity';
import { matchAreas } from './match-quake.job';

const quake = (magnitude: number): Quake => ({ id: 1, magnitude, place: 'x', time: 0 });
const area = (id: number, minMagnitude: number): WatchArea => ({ id, userId: 1, name: `a${id}`, minMagnitude });

describe('matchAreas', () => {
  it('matches areas whose minimum is below the quake magnitude', () => {
    expect(matchAreas(quake(5), [area(1, 4), area(2, 6)]).map((a) => a.id)).toEqual([1]);
  });

  it('matches an area whose minimum equals the quake magnitude', () => {
    expect(matchAreas(quake(4.5), [area(1, 4.5)]).map((a) => a.id)).toEqual([1]);
  });
});
