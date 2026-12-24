import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { WatchAreasController } from './watch-areas.controller';
import { WatchAreasRepository } from './watch-areas.repository';
import { WatchAreasService } from './watch-areas.service';

@Module({
  imports: [UsersModule],
  controllers: [WatchAreasController],
  providers: [WatchAreasService, WatchAreasRepository],
  exports: [WatchAreasRepository],
})
export class WatchAreasModule {}
