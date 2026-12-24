import { Inject, Injectable } from '@nestjs/common';
import type { CreateAreaDto } from './watch-areas.dto';
import { WatchAreasRepository } from './watch-areas.repository';

@Injectable()
export class WatchAreasService {
  constructor(@Inject(WatchAreasRepository) private readonly areas: WatchAreasRepository) {}

  create(userId: number, dto: CreateAreaDto) {
    return this.areas.create({ userId, name: dto.name, minMagnitude: dto.minMagnitude });
  }

  listByUser(userId: number) {
    return this.areas.listByUser(userId);
  }

  get(id: number) {
    return this.areas.get(id);
  }
}
