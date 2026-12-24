// Test helper: one api outbox relay on a shared SQLite file.
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { createDb } from '../../../apps/api/src/db/db.ts';
import { relayOutboxEvents } from '../../../apps/api/src/outbox/outbox.jobs.ts';
import { OutboxPrismaRepository } from '../../../apps/api/src/outbox/outbox.prisma-repository.ts';

const db = createDb(process.env.DATABASE_URL!);
const connection = new Redis(process.env.REDIS_URL!, {
  maxRetriesPerRequest: null,
});
const queue = new Queue('fan-out-event', { connection });
const ids: string[] = [];
console.log('READY');
process.stdin.once('data', () => {
  void relayOutboxEvents(new OutboxPrismaRepository(db.client), {
    add: (name, data, options) => {
      ids.push(options!.jobId!);
      return queue.add(name, data, options);
    },
  }).then(async () => {
    console.log(`RESULT ${JSON.stringify(ids)}`);
    await queue.close();
    connection.disconnect();
    await db.close();
    process.exit(0);
  });
});
