import type { WatchAreaRepository } from '@rnb/db';
import type { CreateAreaDto } from '../dto/watch-areas.dto';

export function createAreasService(areas: WatchAreaRepository) {
  return {
    create: (userId: number, dto: CreateAreaDto) => areas.create({ userId, name: dto.name, minMagnitude: dto.minMagnitude }),
    listByUser: (userId: number) => areas.listByUser(userId),
    get: (id: number) => areas.get(id),
  };
}
