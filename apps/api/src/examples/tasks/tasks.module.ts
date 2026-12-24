import { Module } from '@nestjs/common';
import { DB, type Db } from '../../db/db.ts';
import { TasksController } from './tasks.controller.ts';
import { TasksPrismaRepository } from './tasks.prisma-repository.ts';
import { TASKS_REPOSITORY } from './tasks.repository.ts';
import { TasksService } from './tasks.service.ts';

@Module({
  controllers: [TasksController],
  providers: [
    TasksService,
    {
      provide: TASKS_REPOSITORY,
      inject: [DB],
      useFactory: (db: Db) => new TasksPrismaRepository(db),
    },
  ],
})
export class TasksModule {}
