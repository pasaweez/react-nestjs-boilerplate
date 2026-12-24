/**
 * E1/E5 call site of the core write API. Read, decide (pure), write row + outbox in ONE db.transaction.
 * ADR-0027 shape: interface + Symbol in tasks.repository.ts, this class bound in tasks.module.ts.
 */
import { Inject, Injectable } from '@nestjs/common';
import type { Task, TaskPatch } from '@repo/schemas/examples/tasks';
import { DB } from '../../db/db.module.js';
import type { Db } from '../../db/db.js';
import { appendEvents } from '../../outbox/outbox.prisma-repository.js';
import type { Decision } from '../../outbox/decision.js';
import type { TasksRepository } from './tasks.repository.js';

@Injectable()
export class PrismaTasksRepository implements TasksRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * null = no task with that id for that owner (404; E1 privacy). Lock-first write happens at tx start
   * (db.ts guard 2), so this read-then-write does not fail with SQLITE_BUSY_SNAPSHOT across processes.
   */
  async update(ownerId: string, id: string, decide: (prev: Task) => Decision<Task>): Promise<Task | null> {
    return this.db.transaction(async (tx) => {
      const row = await tx.task.findFirst({ where: { id, ownerId } });
      if (!row) return null;
      const { next, events } = decide(toTask(row));
      await tx.task.update({ where: { id }, data: fromTask(next) });
      await appendEvents(tx, events); // E5: same tx; a failure here rolls back the task update
      return next;
    });
  }

  async listByOwner(ownerId: string): Promise<Task[]> {
    return (await this.db.client.task.findMany({ where: { ownerId }, orderBy: { createdAt: 'desc' } })).map(toTask);
  }
}

declare function toTask(row: unknown): Task;
declare function fromTask(t: Task): never;
export type { TaskPatch };
