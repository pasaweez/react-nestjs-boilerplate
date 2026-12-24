// How E1 registers (not built now; illustrative). apps/api/src/examples/tasks/tasks.module.ts
import { Module } from '@nestjs/common';
import { taskChanged } from '@repo/schemas/examples/tasks';

@Module({
  imports: [LiveModule.forFeature([taskChanged]), TaskWebhooksModule], // E4 live event, E5 producer
  controllers: [TasksController],
  providers: [TasksService, { provide: TASKS_REPOSITORY, useClass: PrismaTasksRepository }],
  exports: [TasksService],
})
export class TasksModule {}

// apps/api/src/examples.ts
import { TasksModule } from './examples/tasks/tasks.module';
export const examples = [TasksModule];
// plus prisma/schema/examples/task.prisma (scalar ownerId, no relation). Nothing else in core changes.
