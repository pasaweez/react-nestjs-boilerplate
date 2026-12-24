import { Module } from '@nestjs/common';
import { QuakesController } from './quakes.controller';
import { QuakesRepository } from './quakes.repository';
import { QuakesService } from './quakes.service';

@Module({
  controllers: [QuakesController],
  providers: [QuakesService, QuakesRepository],
  exports: [QuakesRepository],
})
export class QuakesModule {}
