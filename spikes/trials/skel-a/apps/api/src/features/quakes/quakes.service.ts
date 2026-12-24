import type { QuakeRepository } from '@rnb/db';

export function createQuakesService(quakes: QuakeRepository) {
  return {
    listRecent: (limit = 20) => quakes.listRecent(limit),
  };
}
