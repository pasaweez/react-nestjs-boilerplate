import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MAX_TASKS_PER_USER,
  type CreateTask,
  type Task,
  type TaskStatus,
  type UpdateTask,
} from '@repo/schemas';
import { raise } from '../../outbox/decision.ts';
import {
  TASKS_REPOSITORY,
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
  constructor(@Inject(TASKS_REPOSITORY) tasks: TasksRepository) {
    this.tasks = tasks;
  }

  async list(ownerId: string) {
    return (await this.tasks.list(ownerId)).map(view);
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
    return found(task);
  }

  async delete(ownerId: string, id: string) {
    if (!(await this.tasks.delete(ownerId, id))) throw new NotFoundException();
  }
}
