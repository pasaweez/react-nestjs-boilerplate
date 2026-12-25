import { i18n, type MessageDescriptor } from '@lingui/core';
import { msg, t } from '@lingui/core/macro';

/** What a sign-in answer asks the page to do next. */
export function nextStep(data: unknown): 'two-factor' | 'redirect' | 'home' {
  const answer = (data ?? {}) as {
    twoFactorRedirect?: unknown;
    redirect?: unknown;
    url?: unknown;
  };
  if (answer.twoFactorRedirect) return 'two-factor';
  // The auth client is already leaving for this URL (OAuth authorize flow).
  if (answer.redirect && answer.url) return 'redirect';
  return 'home';
}

export type AuthError = { code?: string; message?: string; status?: number };

const SESSION_ENDED = msg`Your session has ended. Sign in again.`;
const PASSKEY_UNFINISHED = msg`The passkey request did not finish. Try again.`;

// The codes of Better Auth and its plugins that a user can cause. Others show the server text.
const MESSAGES: Record<string, MessageDescriptor> = {
  INVALID_EMAIL_OR_PASSWORD: msg`Invalid email or password`,
  INVALID_EMAIL: msg`Invalid email`,
  INVALID_PASSWORD: msg`Invalid password`,
  PASSWORD_TOO_SHORT: msg`Password too short`,
  PASSWORD_TOO_LONG: msg`Password too long`,
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: msg`User already exists. Use another email.`,
  INVALID_CODE: msg`Invalid code`,
  INVALID_BACKUP_CODE: msg`Invalid backup code`,
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: msg`Too many wrong codes. Sign in again.`,
  ACCOUNT_TEMPORARILY_LOCKED: msg`Too many failed verification attempts. Your account is temporarily locked. Please try again later.`,
  INVALID_TWO_FACTOR_COOKIE: msg`Your two-factor sign-in has expired. Sign in again.`,
  UNAUTHORIZED: SESSION_ENDED,
  UNAUTHORIZED_SESSION: SESSION_ENDED,
  SESSION_REQUIRED: SESSION_ENDED,
  // These also cover a timeout and a lost connection, not only a cancel.
  ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY: PASSKEY_UNFINISHED,
  ERROR_CEREMONY_ABORTED: PASSKEY_UNFINISHED,
  AUTH_CANCELLED: PASSKEY_UNFINISHED,
  ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: msg`This passkey is already registered.`,
  PASSKEY_NOT_FOUND: msg`Passkey not found`,
  AUTHENTICATION_FAILED: msg`Authentication failed`,
  INVALID_NAME_LENGTH: msg`The name length is either too large or too small.`,
  TOTP_CODE_ALREADY_USED: msg`This code was already used. Wait for the next code.`,
  SESSION_NOT_FRESH: msg`Sign out and sign in again, then retry.`,
  invalid_signature: msg`This sign-in link is not valid or has expired. Start again from your app.`,
};

export function errorText(error: AuthError): string {
  const known = MESSAGES[error.code ?? ''];
  if (known) return i18n._(known);
  return error.message ?? t`Something went wrong. Try again.`;
}

export const unreachable = () => t`Could not reach the server. Try again.`;

/** A Better Auth client call as a promise that rejects with the text to show. */
export async function authResult<T>(
  call: Promise<{ data: T; error: AuthError | null }>,
): Promise<NonNullable<T>> {
  const { data, error } = await call.catch(() => {
    throw new Error(unreachable());
  });
  if (error) throw new Error(errorText(error));
  return data as NonNullable<T>;
}

/** Where a failed OIDC sign-in returns: this page again, with its OAuth query. */
export function errorReturnUrl(href: string): string {
  const url = new URL(href);
  const query = new URLSearchParams(url.search);
  query.delete('error');
  url.search = query.toString();
  return url.href;
}
