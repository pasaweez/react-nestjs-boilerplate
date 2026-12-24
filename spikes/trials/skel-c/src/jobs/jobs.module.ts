import { Module } from '@nestjs/common';
import { QuakesModule } from '../quakes/quakes.module';
import { WatchAreasModule } from '../watch-areas/watch-areas.module';
import { JobsService } from './jobs.service';
import { MatchQuakeJob } from './match-quake.job';

@Module({
  imports: [QuakesModule, WatchAreasModule],
  providers: [JobsService, MatchQuakeJob],
  exports: [JobsService],
})
export class JobsModule {}
