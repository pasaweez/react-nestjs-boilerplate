const SCOPES: Record<string, string> = {
  openid: 'Confirm who you are.',
  profile: 'See your name and profile picture.',
  email: 'See your email address.',
  offline_access:
    'Keep access after you sign out. Access continues until you revoke it, or until the app does not refresh it for 30 days.',
};

export const scopeText = (scope: string) =>
  SCOPES[scope] ?? `Use the "${scope}" permission.`;

/** The host the user goes to next. A native app's custom scheme has none, so show the scheme. */
export function redirectHost(redirectUri: string): string {
  try {
    const url = new URL(redirectUri);
    return url.host || url.protocol;
  } catch {
    return 'an unknown address';
  }
}
