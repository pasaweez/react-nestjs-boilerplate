import { afterEach, expect, it, vi } from 'vitest';
import { toIso, toLocalInput } from './local-time.ts';

afterEach(() => vi.unstubAllEnvs());

it('converts between the local input and ISO UTC outside UTC', () => {
  vi.stubEnv('TZ', 'Asia/Kolkata');
  // +05:30, so this also fails when TZ is ignored.
  expect(toIso('2027-01-01T03:15')).toBe('2026-12-31T21:45:00.000Z');
  expect(toLocalInput('2026-12-31T21:45:00.000Z')).toBe('2027-01-01T03:15');
  expect(toIso('')).toBeNull();
  expect(toLocalInput(null)).toBe('');
});
