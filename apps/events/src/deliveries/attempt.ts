/** The Standard Webhooks example schedule: the wait before each attempt (docs/SPEC.md, K3). */
export const RETRY_SCHEDULE_MS: readonly number[] = [
  0,
  5_000,
  5 * 60_000,
  30 * 60_000,
  2 * 3_600_000,
  5 * 3_600_000,
  10 * 3_600_000,
  14 * 3_600_000,
  20 * 3_600_000,
  24 * 3_600_000,
];

export type NextState =
  | { status: 'delivered' }
  | { status: 'pending'; nextAttemptAt: Date }
  | { status: 'dead'; disableEndpoint: boolean };

/**
 * `attemptsBefore` is 0 on the first send. `statusCode` is null when no response arrived.
 * 2xx: delivered. 410: dead, and the endpoint is disabled. Anything else: retry until the schedule
 * ends.
 */
export function nextState(
  attemptsBefore: number,
  statusCode: number | null,
  now: Date,
  schedule = RETRY_SCHEDULE_MS,
): NextState {
  if (statusCode !== null && statusCode >= 200 && statusCode < 300)
    return { status: 'delivered' };
  if (statusCode === 410) return { status: 'dead', disableEndpoint: true };
  const wait = schedule[attemptsBefore + 1];
  if (wait === undefined) return { status: 'dead', disableEndpoint: false };
  return { status: 'pending', nextAttemptAt: new Date(now.getTime() + wait) };
}
