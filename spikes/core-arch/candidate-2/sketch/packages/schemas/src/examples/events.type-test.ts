import { raise, type EventDraft } from '../events/catalog.js';

const ok: EventDraft = raise('task.completed', {
  taskId: 't1',
  title: 'Pay rent',
  completedAt: '2027-01-01T00:00:00+00:00',
  ownerId: 'u1',
});
void ok;

// @ts-expect-error data must match the catalog schema
raise('task.completed', { taskId: 't1' });
