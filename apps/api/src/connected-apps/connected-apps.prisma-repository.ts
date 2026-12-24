import type { Db } from '../db/db.ts';
import type { ConnectedAppsRepository } from './connected-apps.repository.ts';

export class ConnectedAppsPrismaRepository implements ConnectedAppsRepository {
  private readonly db: Db;
  constructor(db: Db) {
    this.db = db;
  }

  async list(userId: string) {
    const consents = await this.db.client.oauthConsent.findMany({
      where: { userId },
      include: { oauthclient: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return consents.map((consent) => ({
      id: consent.id,
      name: consent.oauthclient.name ?? consent.clientId,
      // Better Auth stores a list as JSON text on SQLite.
      scopes: JSON.parse(consent.scopes) as string[],
      grantedAt: consent.createdAt.toISOString(),
    }));
  }

  revoke(userId: string, consentId: string) {
    return this.db.transaction(async (tx) => {
      const consent = await tx.oauthConsent.findFirst({
        where: { id: consentId, userId },
      });
      if (!consent) return false;
      const where = { userId, clientId: consent.clientId };
      // Deleting the consent alone does not stop the refresh grant.
      await tx.oauthRefreshToken.deleteMany({ where });
      await tx.oauthConsent.deleteMany({ where });
      return true;
    });
  }
}
