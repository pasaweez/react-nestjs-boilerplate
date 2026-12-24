import type { TaskStatus } from '@repo/schemas';
import type { Decision } from '../../outbox/decision.ts';

export interface TaskData {
  title: string;
  status: TaskStatus;
  dueAt: Date | null;
  completedAt: Date | null;
}

export interface TaskRow extends TaskData {
  id: string;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Every method is scoped to one owner: another user's task does not exist here. */
export interface TasksRepository {
  list(ownerId: string): Promise<TaskRow[]>;
  find(ownerId: string, id: string): Promise<TaskRow | null>;
  /** Null when the owner already has `max` tasks. Count and insert are one transaction. */
  create(ownerId: string, data: TaskData, max: number): Promise<TaskRow | null>;
  /**
   * Reads, writes and raises the events in one transaction. Null when the owner has no such task.
   */
  update(
    ownerId: string,
    id: string,
    decide: (current: TaskRow) => Decision<Partial<TaskData>>,
  ): Promise<TaskRow | null>;
  delete(ownerId: string, id: string): Promise<boolean>;
}

export const TASKS_REPOSITORY = Symbol('TASKS_REPOSITORY');
