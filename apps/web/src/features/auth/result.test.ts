import { expect, it } from 'vitest';
import { errorReturnUrl, errorText, nextStep } from './result.ts';

it('decides what follows a sign-in answer', () => {
  expect(nextStep({ twoFactorRedirect: true })).toBe('two-factor');
  expect(nextStep({ redirect: true, url: 'http://x.test/consent' })).toBe(
    'redirect',
  );
  expect(nextStep({ redirect: false, token: 't' })).toBe('home');
  expect(nextStep(null)).toBe('home');
});

it('has a text for every error', () => {
  expect(errorText({ code: 'TOTP_CODE_ALREADY_USED' })).toBe(
    'This code was already used. Wait for the next code.',
  );
  expect(errorText({ message: 'Invalid code' })).toBe('Invalid code');
  expect(errorText({ status: 500 })).toBe('Something went wrong. Try again.');
});

it('returns a failed OIDC sign-in to the same query, without the old error', () => {
  expect(
    errorReturnUrl('http://web.test/sign-in?a=1&ba_param=a&error=x&sig=s'),
  ).toBe('http://web.test/sign-in?a=1&ba_param=a&sig=s');
});
