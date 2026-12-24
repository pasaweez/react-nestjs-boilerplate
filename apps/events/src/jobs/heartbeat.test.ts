import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { startHeartbeat } from './heartbeat.ts';

const dir = mkdtempSync(join(tmpdir(), 'heartbeat-'));
afterEach(() => {
  vi.useRealTimers();
  rmSync(dir, { recursive: true, force: true });
});

it('writes only while healthy, and stops', () => {
  vi.useFakeTimers();
  const file = join(dir, 'beat');
  let healthy = false;
  const stop = startHeartbeat(file, () => healthy, 1000);
  vi.advanceTimersByTime(2000);
  expect(existsSync(file)).toBe(false);
  healthy = true;
  vi.advanceTimersByTime(1000);
  expect(existsSync(file)).toBe(true);
  stop();
  rmSync(file);
  vi.advanceTimersByTime(2000);
  expect(existsSync(file)).toBe(false);
});
