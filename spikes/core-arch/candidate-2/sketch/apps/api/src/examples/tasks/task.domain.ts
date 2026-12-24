/**
 * E1 + E5 business rules as pure functions (call-site sketch; built with E1, not with the core).
 * The domain decides the next row AND the events it raises. The repository only persists the decision.
 */
import { raise } from '@repo/schemas';
import type { Task, TaskPatch } from '@repo/schemas/examples/tasks';
import type { Decision } from '../../outbox/decision.js';

/**
 * completedAt follows the status (E1). Entering `done` raises task.completed (E5).
 * Replaying the same PATCH on a done task: status unchanged -> completedAt kept -> no event
 * (and the outbox eventKey would dedupe it anyway).
 */
export function applyPatch(prev: Task, patch: TaskPatch, now: Date): Decision<Task> {
  const status = patch.status ?? prev.status;
  const entersDone = status === 'done' && prev.status !== 'done';
  const completedAt = status !== 'done' ? null : entersDone ? now.toISOString() : prev.completedAt;
  const dueAt = patch.dueAt === undefined ? prev.dueAt : patch.dueAt;
  const next: Task = {
    ...prev,
    title: patch.title ?? prev.title,
    status,
    dueAt,
    completedAt,
    reminderSentAt: dueAt === prev.dueAt ? prev.reminderSentAt : null, // E3: a new due date gets a new reminder
    updatedAt: now.toISOString(),
  };
  const events = entersDone
    ? [raise('task.completed', { taskId: next.id, title: next.title, completedAt: completedAt!, ownerId: next.ownerId })]
    : [];
  return { next, events };
}
