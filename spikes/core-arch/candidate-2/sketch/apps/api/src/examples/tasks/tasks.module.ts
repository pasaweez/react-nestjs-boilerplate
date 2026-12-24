/**
 * E1 registration call site. The module is ordinary Nest; it becomes part of the app only because
 * `src/examples.ts` lists it in `examples.modules`. Nothing in core names it.
 */
import { Module } from '@nestjs/common';
import { TasksController } from './tasks.controller.js';
import { TasksInternalController } from './tasks-internal.controller.js';
import { PrismaTasksRepository } from './tasks.prisma-repository.js';
import { TASKS_REPOSITORY } from './tasks.repository.js';
import { TasksService } from './tasks.service.js';

@Module({
  controllers: [TasksController, TasksInternalController],
  providers: [TasksService, { provide: TASKS_REPOSITORY, useClass: PrismaTasksRepository }],
})
export class TasksModule {}

/*
 * tasks.service.ts (thin):
 *   update(auth, id, patch) {
 *     const t = await this.repo.update(auth.userId, id, (prev) => applyPatch(prev, patch, this.clock.now()))
 *     if (!t) throw new NotFoundException()
 *     return t
 *   }
 */
