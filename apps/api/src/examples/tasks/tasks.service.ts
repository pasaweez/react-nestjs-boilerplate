import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  decodeCursor,
  encodeCursor,
  MAX_TASKS_PER_USER,
  type CreateTask,
  type Page,
  type Task,
  type TaskStatus,
  type UpdateTask,
} from '@repo/schemas';
import { LiveGateway } from '../../live/live.gateway.ts';
import { raise } from '../../outbox/decision.ts';
import { AttachmentFiles } from './attachments.files.ts';
import {
  TASKS_REPOSITORY,
  type TaskFilter,
  type TaskRow,
  type TasksRepository,
} from './tasks.repository.ts';

/** Set when the task becomes done, kept while it stays done, cleared when it leaves done. */
const completedAt = (status: TaskStatus, before: Date | null) =>
  status === 'done' ? (before ?? new Date()) : null;

const date = (value: string | null) =>
  value === null ? null : new Date(value);

const view = (task: TaskRow): Task => ({
  ...task,
  dueAt: task.dueAt?.toISOString() ?? null,
  completedAt: task.completedAt?.toISOString() ?? null,
  createdAt: task.createdAt.toISOString(),
  updatedAt: task.updatedAt.toISOString(),
});

const found = (task: TaskRow | null) => {
  if (!task) throw new NotFoundException();
  return view(task);
};

@Injectable()
export class TasksService {
  private readonly tasks: TasksRepository;
  private readonly live: LiveGateway;
  private readonly files: AttachmentFiles;
  constructor(
    @Inject(TASKS_REPOSITORY) tasks: TasksRepository,
    @Inject(LiveGateway) live: LiveGateway,
    @Inject(AttachmentFiles) files: AttachmentFiles,
  ) {
    this.tasks = tasks;
    this.live = live;
    this.files = files;
  }

  /** After the commit. The response does not wait for it. */
  private changed(ownerId: string, taskId: string) {
    void this.live.send(ownerId, 'task.changed', { taskId });
  }

  async list(
    ownerId: string,
    filter: TaskFilter,
    { limit, cursor }: { limit: number; cursor?: string },
  ): Promise<Page<Task>> {
    // One row more than the page tells if there is a next one.
    const rows = await this.tasks.list(ownerId, filter, {
      after: cursor ? decodeCursor(cursor) : null,
      take: limit + 1,
    });
    const items = rows.slice(0, limit);
    return {
      items: items.map(view),
      nextCursor: rows.length > limit ? encodeCursor(items[limit - 1]) : null,
    };
  }

  async get(ownerId: string, id: string) {
    return found(await this.tasks.find(ownerId, id));
  }

  async create(ownerId: string, { title, status, dueAt }: CreateTask) {
    const task = await this.tasks.create(
      ownerId,
      {
        title,
        status,
        dueAt: date(dueAt ?? null),
        completedAt: completedAt(status, null),
      },
      MAX_TASKS_PER_USER,
    );
    if (!task)
      throw new ConflictException(`At most ${MAX_TASKS_PER_USER} tasks`);
    this.changed(ownerId, task.id);
    return view(task);
  }

  async update(ownerId: string, id: string, { dueAt, ...input }: UpdateTask) {
    const task = await this.tasks.update(ownerId, id, (current) => {
      const completed = completedAt(
        input.status ?? current.status,
        current.completedAt,
      );
      return {
        next: {
          ...input,
          ...(dueAt !== undefined && { dueAt: date(dueAt) }),
          completedAt: completed,
        },
        // Only the change to done is an event, not an edit of a done task.
        events:
          completed && !current.completedAt
            ? [
                raise('task.completed', {
                  taskId: id,
                  title: input.title ?? current.title,
                  completedAt: completed.toISOString(),
                  ownerId,
                }),
              ]
            : [],
      };
    });
    if (task) this.changed(ownerId, id);
    return found(task);
  }

  async delete(ownerId: string, id: string) {
    const attachmentIds = await this.tasks.delete(ownerId, id);
    if (!attachmentIds) throw new NotFoundException();
    for (const attachmentId of attachmentIds)
      await this.files.discard(attachmentId);
    this.changed(ownerId, id);
  }
}
