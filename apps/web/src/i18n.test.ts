import { expect, it } from 'vitest';
import { detectLocale } from './i18n.ts';

it('takes the saved choice first', () => {
  expect(detectLocale('th', ['en-US'])).toBe('th');
  expect(detectLocale('en', ['th'])).toBe('en');
});

it('takes the first browser language we have, in order of preference', () => {
  expect(detectLocale(null, ['xx-XX', 'th', 'en'])).toBe('th');
  expect(detectLocale(null, ['en-GB', 'th'])).toBe('en');
  expect(detectLocale(null, ['th-TH'])).toBe('th');
});

it('falls back to English', () => {
  expect(detectLocale(null, ['xx-XX', 'yy'])).toBe('en');
  expect(detectLocale(null, [])).toBe('en');
  expect(detectLocale('xx', ['yy'])).toBe('en');
  expect(detectLocale('junk', ['th'])).toBe('th');
});
