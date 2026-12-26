import type { EventDraft, Position, TaskStatus } from '@repo/schemas';
import type { Db } from '../../db/db.ts';
import type { Task } from '../../generated/client.ts';
import type { Decision } from '../../outbox/decision.ts';
import { appendEvents } from '../../outbox/outbox.prisma-repository.ts';
import type {
  DueTask,
  TaskData,
  TaskFilter,
  TaskRow,
  TasksRepository,
} from './tasks.repository.ts';

// SQLite stores the status as text. Only the validated schemas write it.
// `remindedDueAt` stays in here: no caller needs it.
const row = (task: Task): TaskRow => ({
  id: task.id,
  ownerId: task.ownerId,
  title: task.title,
  status: task.status as TaskStatus,
  dueAt: task.dueAt,
  completedAt: task.completedAt,
  createdAt: task.createdAt,
  updatedAt: task.updatedAt,
});

export class TasksPrismaRepository implements TasksRepository {
  private readonly db: Db;
  constructor(db: Db) {
    this.db = db;
  }

  async list(
    ownerId: string,
    { statuses, dueBefore }: TaskFilter,
    { after, take }: { after: Position | null; take: number },
  ) {
    const tasks = await this.db.client.task.findMany({
      where: {
        ownerId,
        status: { in: statuses },
        dueAt: { lt: dueBefore },
        // Not Prisma's `cursor`: that one needs the row to exist.
        ...(after && {
          OR: [
            { createdAt: { lt: after.createdAt } },
            { createdAt: after.createdAt, id: { lt: after.id } },
          ],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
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

  delete(ownerId: string, id: string) {
    return this.db.transaction(async (tx) => {
      const task = await tx.task.findFirst({
        where: { id, ownerId },
        select: { attachments: { select: { id: true } } },
      });
      if (!task) return null;
      // The rows of the attachments go with it (onDelete: Cascade).
      await tx.task.delete({ where: { id } });
      return task.attachments.map((attachment) => attachment.id);
    });
  }

  remindDue(
    { after, until, limit }: { after: Date; until: Date; limit: number },
    event: (task: DueTask) => EventDraft,
  ) {
    return this.db.transaction(async (tx) => {
      // Raw SQL: Prisma has no update with a limit, and it would also change `updatedAt`.
      const rows = await tx.$queryRaw<
        (Omit<DueTask, 'dueAt'> & { dueAt: string | Date })[]
      >`
        UPDATE "Task" SET "remindedDueAt" = "dueAt"
        WHERE "id" IN (SELECT "id" FROM "Task"
          WHERE "dueAt" > ${after} AND "dueAt" <= ${until} AND "status" <> 'done'
            AND "remindedDueAt" IS NOT "dueAt"
          ORDER BY "dueAt" LIMIT ${limit})
        RETURNING "id", "ownerId", "title", "dueAt"`;
      const tasks = rows.map((r) => ({ ...r, dueAt: new Date(r.dueAt) }));
      await appendEvents(tx, tasks.map(event));
      return tasks;
    });
  }
}
