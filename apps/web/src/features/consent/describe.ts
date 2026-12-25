import { i18n, type MessageDescriptor } from '@lingui/core';
import { msg, t } from '@lingui/core/macro';

const SCOPES: Record<string, MessageDescriptor> = {
  openid: msg`Confirm who you are.`,
  profile: msg`See your name and profile picture.`,
  email: msg`See your email address.`,
  offline_access: msg`Keep access after you sign out. Access continues until you revoke it, or until the app does not refresh it for 30 days.`,
};

export const scopeText = (scope: string) => {
  const known = SCOPES[scope];
  return known ? i18n._(known) : t`Use the "${scope}" permission.`;
};

/** The host the user goes to next. A native app's custom scheme has none, so show the scheme. */
export function redirectHost(redirectUri: string): string {
  try {
    const url = new URL(redirectUri);
    return url.host || url.protocol;
  } catch {
    return t`an unknown address`;
  }
}
