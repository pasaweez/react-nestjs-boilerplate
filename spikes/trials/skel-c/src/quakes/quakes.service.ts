import { Inject, Injectable } from '@nestjs/common';
import { QuakesRepository } from './quakes.repository';

@Injectable()
export class QuakesService {
  constructor(@Inject(QuakesRepository) private readonly quakes: QuakesRepository) {}

  listRecent(limit = 20) {
    return this.quakes.listRecent(limit);
  }
}
