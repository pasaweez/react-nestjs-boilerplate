import { Module } from '@nestjs/common';
import { AlertsModule } from './alerts/alerts.module';
import { DatabaseModule } from './database/database.module';
import { JobsModule } from './jobs/jobs.module';
import { QuakesModule } from './quakes/quakes.module';
import { UsersModule } from './users/users.module';
import { WatchAreasModule } from './watch-areas/watch-areas.module';

@Module({
  imports: [DatabaseModule, UsersModule, WatchAreasModule, QuakesModule, AlertsModule, JobsModule],
})
export class AppModule {}
