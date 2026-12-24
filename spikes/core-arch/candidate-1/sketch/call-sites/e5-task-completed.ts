// packages/schemas/src/examples/events/task-completed.ts
export const taskCompleted = defineEvent({
  type: 'task.completed', source: 'app', audience: 'user',
  description: 'A task was marked done.',
  data: z.strictObject({ taskId: z.string(), title: z.string(), completedAt: z.iso.datetime(), ownerId: z.string() }),
});

// examples/task-webhooks/task-webhooks.module.ts
@Module({
  imports: [OutboxModule.forFeature([taskCompleted])],
  providers: [TaskCompletedProducer],
  exports: [TaskCompletedProducer],
})
export class TaskWebhooksModule {}

// examples/task-webhooks/task-completed.producer.ts
@Injectable()
export class TaskCompletedProducer {
  constructor(@Inject(OutboxService) private readonly outbox: OutboxService) {}

  async taskWritten(tx: Tx, before: Task, after: Task): Promise<void> {
    if (before.status === 'done' || after.status !== 'done' || !after.completedAt) return;
    await this.outbox.raise(tx, taskCompleted, {
      ownerId: after.ownerId,
      eventKey: `task.completed:${after.id}:${after.completedAt}`,
      data: { taskId: after.id, title: after.title, completedAt: after.completedAt, ownerId: after.ownerId },
    });
  }
}

// examples/tasks/tasks.repository.ts
export interface TasksRepository {
  update(
    ownerId: string,
    id: string,
    change: (current: Task) => TaskPatch,
    onWritten: (tx: Tx, before: Task, after: Task) => Promise<void>,
  ): Promise<Task | null>;
}

// examples/tasks/tasks.prisma-repository.ts
update(ownerId, id, change, onWritten) {
  return this.prisma.transaction(async (tx) => {
    const db = asPrismaTx(tx);
    const row = await db.task.findFirst({ where: { id, ownerId } });
    if (!row) return null;
    const before = toTask(row);
    const after = toTask(await db.task.update({ where: { id }, data: change(before) }));
    await onWritten(tx, before, after); // throws -> task update rolls back (E5 rollback scenario)
    return after;
  });
}

// examples/tasks/tasks.service.ts
async update(ownerId: string, id: string, input: UpdateTask): Promise<Task> {
  const task = await this.tasks.update(ownerId, id, (cur) => applyUpdate(cur, input, new Date()),
    (tx, before, after) => this.completed.taskWritten(tx, before, after));
  if (!task) throw new DomainError('TASK_NOT_FOUND', 404);
  await this.live.publish(taskChanged, ownerId, task, `task-changed-${task.id}-${Date.parse(task.updatedAt)}`);
  return task;
}
