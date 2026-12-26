import { afterEach, expect, it, vi } from 'vitest';
import { safeNext } from './next.ts';

const ORIGIN = 'http://web.test';
const APP = `${ORIGIN}/app`;

it('accepts only a path in this app', () => {
  expect(safeNext('/settings/webhooks?a=1', APP)).toBe(
    `${ORIGIN}/app/settings/webhooks?a=1`,
  );
  for (const bad of [
    '//evil.test',
    '/\\evil.test',
    '/\\',
    '/\\[',
    '/\t/evil.test',
    'https://evil.test/',
    'javascript:alert(1)',
    'settings',
    '',
    null,
    ['/a', '/b'],
  ])
    expect(safeNext(bad, APP), String(bad)).toBeUndefined();
});

it('keeps next inside the app under BASE_PATH', () => {
  const app = 'http://web.test/shop/app';
  expect(safeNext('/settings/api-keys', app)).toBe(
    'http://web.test/shop/app/settings/api-keys',
  );
  for (const bad of [
    '/../../other',
    '/%2e%2e/%2e%2e/other',
    '//evil.test',
    // nginx reads these as `/`.
    '/..%2f..%2fother',
    '/x/..%2F..%2F..%2Fother',
    '/..%5c..%5cother',
  ])
    expect(safeNext(bad, app), bad).toBeUndefined();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  ['/shop', 'http://web.test/shop/app/'],
  ['', 'http://web.test/app/'],
])('returns to the app home with no next: "%s"', async (basePath, expected) => {
  vi.stubEnv('VITE_BASE_PATH', basePath);
  vi.stubGlobal('window', {
    location: { origin: 'http://web.test', search: '' },
  });
  vi.resetModules();
  const fresh = await import('./next.ts');
  expect(fresh.returnUrl()).toBe(expected);
});
