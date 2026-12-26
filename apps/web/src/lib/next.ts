import { APP_PATH } from '../config.ts';

/** Where the app starts, for example `https://example.com/shop/app`. No slash at the end. */
export const appUrl = () => window.location.origin + APP_PATH;

/**
 * The page to return to after sign-in, as an absolute URL in this app. Accepts only a relative path
 * that starts with one `/`, so a crafted link cannot send the user to another site or app.
 */
export function safeNext(next: unknown, appUrl: string): string | undefined {
  if (typeof next !== 'string' || !/^\/(?!\/)/.test(next)) return;
  // The URL parser reads `/\host` as `//host`, so the result is checked too.
  if (URL.parse(next, appUrl)?.origin !== new URL(appUrl).origin) return;
  // `/..` must not leave the app: another product can be on this origin.
  const url = URL.parse(appUrl + next);
  // nginx decodes an escaped slash, so `/..%2f` leaves the app there.
  if (!url || /%2f|%5c/i.test(url.pathname)) return;
  if (url.href.startsWith(`${appUrl}/`)) return url.href;
}

export const nextFromLocation = () =>
  safeNext(new URLSearchParams(window.location.search).get('next'), appUrl());

/** Where a sign-in that leaves the page comes back to. */
export const returnUrl = () => nextFromLocation() ?? `${appUrl()}/`;
