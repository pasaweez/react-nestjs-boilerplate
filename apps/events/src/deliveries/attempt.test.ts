import { describe, expect, it } from 'vitest';
import { nextState, RETRY_SCHEDULE_MS } from './attempt.ts';

const now = new Date('2026-01-01T00:00:00Z');

describe('nextState', () => {
  it('delivers on 2xx and disables on 410', () => {
    expect(nextState(0, 204, now)).toEqual({ status: 'delivered' });
    expect(nextState(0, 410, now)).toEqual({
      status: 'dead',
      disableEndpoint: true,
    });
  });

  it('retries everything else on the schedule, then gives up', () => {
    expect(RETRY_SCHEDULE_MS).toHaveLength(10);
    for (const status of [null, 302, 400, 500]) {
      expect(nextState(0, status, now)).toEqual({
        status: 'pending',
        nextAttemptAt: new Date('2026-01-01T00:00:05Z'),
      });
    }
    expect(nextState(8, 500, now)).toMatchObject({
      nextAttemptAt: new Date('2026-01-02T00:00:00Z'),
    });
    expect(nextState(9, 500, now)).toEqual({
      status: 'dead',
      disableEndpoint: false,
    });
  });
});
