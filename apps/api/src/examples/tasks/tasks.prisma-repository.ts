import type { TaskStatus } from '@repo/schemas';
import type { Db } from '../../db/db.ts';
import type { Task } from '../../generated/client.ts';
import type { Decision } from '../../outbox/decision.ts';
import { appendEvents } from '../../outbox/outbox.prisma-repository.ts';
import type { TaskData, TaskRow, TasksRepository } from './tasks.repository.ts';

// SQLite stores the status as text. Only the validated schemas write it.
const row = (task: Task): TaskRow => ({
  ...task,
  status: task.status as TaskStatus,
});

export class TasksPrismaRepository implements TasksRepository {
  private readonly db: Db;
  constructor(db: Db) {
    this.db = db;
  }

  async list(ownerId: string) {
    // ponytail: no pagination, the per-user task limit bounds the list.
    const tasks = await this.db.client.task.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'desc' },
    });
    return tasks.map(row);
  }

  async find(ownerId: string, id: string) {
    const task = await this.db.client.task.findFirst({
      where: { id, ownerId },
    });
    return task && row(task);
  }

  create(ownerId: string, data: TaskData, max: number) {
    // The transaction holds the write lock, so parallel creates cannot pass the limit.
    return this.db.transaction(async (tx) => {
      if ((await tx.task.count({ where: { ownerId } })) >= max) return null;
      return row(await tx.task.create({ data: { ...data, ownerId } }));
    });
  }

  update(
    ownerId: string,
    id: string,
    decide: (current: TaskRow) => Decision<Partial<TaskData>>,
  ) {
    return this.db.transaction(async (tx) => {
      const current = await tx.task.findFirst({ where: { id, ownerId } });
      if (!current) return null;
      const { next, events } = decide(row(current));
      const task = await tx.task.update({ where: { id }, data: next });
      await appendEvents(tx, events);
      return row(task);
    });
  }

  async delete(ownerId: string, id: string) {
    const { count } = await this.db.client.task.deleteMany({
      where: { id, ownerId },
    });
    return count > 0;
  }
}
