import type { EventDraft, Position, TaskStatus } from '@repo/schemas';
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

export interface TaskFilter {
  statuses?: TaskStatus[];
  dueBefore?: Date;
}

export interface DueTask {
  id: string;
  ownerId: string;
  title: string;
  dueAt: Date;
}

/** Scoped to one owner, except `remindDue`: another user's task does not exist here. */
export interface TasksRepository {
  /** Newest first, at most `take` rows after the position. */
  list(
    ownerId: string,
    filter: TaskFilter,
    page: { after: Position | null; take: number },
  ): Promise<TaskRow[]>;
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
  /** The ids of its attachments, deleted with it. Null when the owner has no such task. */
  delete(ownerId: string, id: string): Promise<string[] | null>;
  /**
   * For the timed job, all owners. Marks at most `limit` open tasks due in the window that had no
   * reminder for their due date, and raises the events in the same transaction.
   */
  remindDue(
    window: { after: Date; until: Date; limit: number },
    event: (task: DueTask) => EventDraft,
  ): Promise<DueTask[]>;
}

export const TASKS_REPOSITORY = Symbol('TASKS_REPOSITORY');
