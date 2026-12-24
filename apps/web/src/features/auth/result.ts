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

const MESSAGES: Record<string, string> = {
  TOTP_CODE_ALREADY_USED: 'This code was already used. Wait for the next code.',
  SESSION_NOT_FRESH: 'Sign out and sign in again, then retry.',
  invalid_signature:
    'This sign-in link is not valid or has expired. Start again from your app.',
};

export function errorText(error: AuthError): string {
  return (
    MESSAGES[error.code ?? ''] ??
    error.message ??
    'Something went wrong. Try again.'
  );
}

export const UNREACHABLE = 'Could not reach the server. Try again.';

/** A Better Auth client call as a promise that rejects with the text to show. */
export async function authResult<T>(
  call: Promise<{ data: T; error: AuthError | null }>,
): Promise<NonNullable<T>> {
  const { data, error } = await call.catch(() => {
    throw new Error(UNREACHABLE);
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
