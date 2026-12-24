import { Controller, Get, Inject, Query } from '@nestjs/common';
import type { ListQuakesQuery } from './quakes.dto';
import { QuakesService } from './quakes.service';

@Controller('quakes')
export class QuakesController {
  constructor(@Inject(QuakesService) private readonly quakes: QuakesService) {}

  @Get()
  list(@Query() query: ListQuakesQuery) {
    return this.quakes.listRecent(query.limit ? Number(query.limit) : undefined);
  }
}
