/**
 * The page to return to after sign-in, as an absolute URL on this origin. Accepts only a relative
 * path that starts with one `/`, so a crafted link cannot send the user to another site.
 */
export function safeNext(next: unknown, origin: string): string | undefined {
  if (typeof next !== 'string' || !/^\/(?!\/)/.test(next)) return;
  // The URL parser reads `/\host` as `//host`, so the result is checked too.
  const url = URL.parse(next, origin);
  if (url?.origin === origin) return url.href;
}

export const nextFromLocation = () =>
  safeNext(
    new URLSearchParams(window.location.search).get('next'),
    window.location.origin,
  );

/** Where a sign-in that leaves the page comes back to. */
export const returnUrl = () =>
  nextFromLocation() ?? `${window.location.origin}/`;
