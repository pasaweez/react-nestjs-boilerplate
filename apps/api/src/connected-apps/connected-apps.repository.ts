import type { ConnectedApp } from '@repo/schemas';

export interface ConnectedAppsRepository {
  /** The clients this user gave consent to. */
  list(userId: string): Promise<ConnectedApp[]>;
  /**
   * Removes the consent and the user's refresh tokens for that client, in one transaction.
   * False when the user has no such consent.
   */
  revoke(userId: string, consentId: string): Promise<boolean>;
}

export const CONNECTED_APPS_REPOSITORY = Symbol('CONNECTED_APPS_REPOSITORY');
