import { expect, it } from 'vitest';
import { safeNext } from './next.ts';

const ORIGIN = 'http://web.test';

it('accepts only a path on this origin', () => {
  expect(safeNext('/settings/webhooks?a=1', ORIGIN)).toBe(
    `${ORIGIN}/settings/webhooks?a=1`,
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
    expect(safeNext(bad, ORIGIN), String(bad)).toBeUndefined();
});
