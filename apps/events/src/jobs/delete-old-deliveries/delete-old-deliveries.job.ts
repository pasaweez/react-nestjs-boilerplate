import type { DeliveriesRepository } from '../../deliveries/deliveries.repository.ts';

const DAY_MS = 86_400_000;

/** Runs at start and then once a day: a daily restart must not skip the cleanup forever. */
export function startCleanup(
  deliveries: DeliveriesRepository,
  retentionDays: number,
) {
  let running: Promise<unknown>;
  const run = () => {
    running = deliveries
      .deleteFinishedBefore(new Date(Date.now() - retentionDays * DAY_MS))
      .catch((error: Error) => console.error(`cleanup: ${error.message}`));
  };
  run();
  const timer = setInterval(run, DAY_MS);
  return async () => {
    clearInterval(timer);
    await running;
  };
}
