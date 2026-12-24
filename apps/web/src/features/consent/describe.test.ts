import { expect, it } from 'vitest';
import { redirectHost, scopeText } from './describe.ts';

it('names the redirect host, also for a custom scheme or junk', () => {
  expect(redirectHost('http://127.0.0.1:8090/callback')).toBe('127.0.0.1:8090');
  expect(redirectHost('https://good.example@evil.example/cb')).toBe(
    'evil.example',
  );
  expect(redirectHost('cursor:/callback')).toBe('cursor:');
  expect(redirectHost('')).toBe('an unknown address');
});

it('never shows a bare scope name', () => {
  expect(scopeText('offline_access')).toContain('after you sign out');
  expect(scopeText('tasks:read')).toBe('Use the "tasks:read" permission.');
});
