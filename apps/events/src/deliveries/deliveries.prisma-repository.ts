import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '../generated/client.ts';
import type { NextState } from './attempt.ts';
import type {
  AttemptEntry,
  ClaimedDelivery,
  DeliveriesRepository,
  ListedDelivery,
  NewDelivery,
} from './deliveries.repository.ts';

const MAX_LOG = 10;

export class DeliveriesPrismaRepository implements DeliveriesRepository {
  private readonly prisma: PrismaClient;
  constructor(url: string) {
    this.prisma = new PrismaClient({ datasourceUrl: url });
  }

  async subscribedEndpointIds(ownerId: string, eventType: string) {
    const found = await this.prisma.webhookEndpoint.findMany({
      where: { ownerId, active: true, eventTypes: { has: eventType } },
      select: { id: true },
    });
    return found.map((e) => e.id);
  }

  async listNewest(endpointId: string, limit: number) {
    const rows = await this.prisma.delivery.findMany({
      where: { endpointId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        eventType: true,
        status: true,
        attempts: true,
        createdAt: true,
        deliveredAt: true,
        attemptLog: true,
      },
    });
    // MongoDB has no enum or JSON types here: only this service writes these fields.
    return rows as unknown as ListedDelivery[];
  }

  async insert(delivery: NewDelivery) {
    try {
      await this.prisma.delivery.create({
        data: {
          ...delivery,
          payload: delivery.payload as Prisma.InputJsonObject,
        },
      });
      return true;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        return false;
      throw error;
    }
  }

  async hasPendingTest(endpointId: string) {
    const found = await this.prisma.delivery.findFirst({
      where: { endpointId, eventType: 'webhook.test', status: 'pending' },
      select: { id: true },
    });
    return found !== null;
  }

  async claimOne(now: Date, leaseMs: number): Promise<ClaimedDelivery | null> {
    const due = {
      status: 'pending',
      nextAttemptAt: { lte: now },
      lockedUntil: { lte: now },
    };
    const claimToken = randomUUID();
    for (;;) {
      const first = await this.prisma.delivery.findFirst({
        where: due,
        orderBy: { nextAttemptAt: 'asc' },
        select: { id: true },
      });
      if (!first) return null;
      // The filter is the lock: count 0 means another relay took the row first. Prisma runs
      // this in a MongoDB transaction (seen in the profiler), so two claims cannot both win.
      const { count } = await this.prisma.delivery.updateMany({
        where: { id: first.id, ...due },
        data: {
          lockedUntil: new Date(now.getTime() + leaseMs),
          claimToken,
        },
      });
      if (!count) continue;
      const row = await this.prisma.delivery.findFirst({
        where: { id: first.id, claimToken },
        include: { endpoint: true },
      });
      // Null: the endpoint was deleted, and its deliveries with it.
      return row && { ...row, claimToken };
    }
  }

  async finish(claimed: ClaimedDelivery, entry: AttemptEntry, next: NextState) {
    const at = new Date(entry.at);
    const { count } = await this.prisma.delivery.updateMany({
      where: { id: claimed.id, claimToken: claimed.claimToken },
      data: {
        status: next.status,
        attempts: claimed.attempts + 1,
        attemptLog: [...claimed.attemptLog, entry].slice(
          -MAX_LOG,
        ) as Prisma.InputJsonObject[],
        ...(next.status === 'pending' && {
          nextAttemptAt: next.nextAttemptAt,
        }),
        ...(next.status === 'delivered' && { deliveredAt: at }),
        // Ends the lease, or it would delay a short retry.
        lockedUntil: at,
        claimToken: null,
      },
    });
    // After the claim check, so a relay that lost its claim cannot disable the endpoint. A crash
    // here leaves it active; its next delivery gets 410 again and disables it then.
    if (count > 0 && next.status === 'dead' && next.disableEndpoint)
      await this.prisma.webhookEndpoint.updateMany({
        where: { id: claimed.endpoint.id },
        data: { active: false, disabledAt: at },
      });
    return count > 0;
  }

  async deleteFinishedBefore(before: Date) {
    const { count } = await this.prisma.delivery.deleteMany({
      where: {
        status: { in: ['delivered', 'dead'] },
        createdAt: { lt: before },
      },
    });
    return count;
  }

  async onApplicationShutdown() {
    await this.prisma.$disconnect();
  }
}
