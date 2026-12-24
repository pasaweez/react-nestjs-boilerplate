import { BadRequestException, Body, Controller, Get, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import type { CreateAreaDto } from './watch-areas.dto';
import { WatchAreasService } from './watch-areas.service';

@Controller('areas')
@UseGuards(AuthGuard)
export class WatchAreasController {
  constructor(@Inject(WatchAreasService) private readonly areas: WatchAreasService) {}

  @Post()
  create(@Req() req: { userId: number }, @Body() dto: CreateAreaDto) {
    if (typeof dto?.name !== 'string' || typeof dto.minMagnitude !== 'number') {
      throw new BadRequestException('name and minMagnitude required');
    }
    return this.areas.create(req.userId, dto);
  }

  @Get()
  list(@Req() req: { userId: number }) {
    return this.areas.listByUser(req.userId);
  }
}
