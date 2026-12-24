import type { EventCatalogShape } from '@repo/schemas';
import { Redis } from 'ioredis';
import type { WorkerConfig } from '../config.ts';
import { DeliveriesPrismaRepository } from '../deliveries/deliveries.prisma-repository.ts';
import { startCleanup } from './delete-old-deliveries/delete-old-deliveries.job.ts';
import { startFanOut } from './fan-out-event/fan-out-event.job.ts';
import { startHeartbeat } from './heartbeat.ts';
import {
  startRelay,
  type RelayOptions,
} from './relay-deliveries/relay-deliveries.job.ts';

/** `options` is for tests: production passes nothing. */
export function startWorker(
  config: WorkerConfig,
  options: RelayOptions & { catalog?: EventCatalogShape } = {},
) {
  const deliveries = new DeliveriesPrismaRepository(config.EVENTS_DATABASE_URL);
  const connection = new Redis(config.REDIS_URL, {
    maxRetriesPerRequest: null,
  });
  connection.on('error', (error) => console.error(`redis: ${error.message}`));
  const fanOutWorker = startFanOut(connection, deliveries, options.catalog);
  const stopRelay = startRelay(deliveries, options);
  const stopCleanup = startCleanup(deliveries, config.DELIVERY_RETENTION_DAYS);

  const stopHeartbeat = config.WORKER_HEARTBEAT_FILE
    ? startHeartbeat(
        config.WORKER_HEARTBEAT_FILE,
        () => connection.status === 'ready',
      )
    : undefined;

  return async function stop() {
    stopHeartbeat?.();
    await stopRelay();
    await stopCleanup();
    // With Redis down a graceful close never returns (spikes/core-p5), so force it.
    await fanOutWorker.close(connection.status !== 'ready');
    connection.disconnect();
    await deliveries.onApplicationShutdown();
  };
}
