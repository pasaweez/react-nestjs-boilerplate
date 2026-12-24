import type { OnApplicationShutdown } from '@nestjs/common';
import { PrismaClient } from '../generated/client.ts';
import type {
  EndpointsRepository,
  NewEndpoint,
} from './endpoints.repository.ts';

const omit = { secrets: true } as const;

export class EndpointsPrismaRepository
  implements EndpointsRepository, OnApplicationShutdown
{
  private readonly prisma: PrismaClient;
  constructor(url: string) {
    this.prisma = new PrismaClient({ datasourceUrl: url });
  }

  create(data: NewEndpoint) {
    return this.prisma.webhookEndpoint.create({ data, omit });
  }

  count(ownerId: string) {
    return this.prisma.webhookEndpoint.count({ where: { ownerId } });
  }

  list(ownerId: string) {
    return this.prisma.webhookEndpoint.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'asc' },
      omit,
    });
  }

  find(ownerId: string, id: string) {
    return this.prisma.webhookEndpoint.findFirst({
      where: { id, ownerId },
      omit,
    });
  }

  async delete(ownerId: string, id: string) {
    const { count } = await this.prisma.webhookEndpoint.deleteMany({
      where: { id, ownerId },
    });
    return count > 0;
  }

  async onApplicationShutdown() {
    await this.prisma.$disconnect();
  }
}
