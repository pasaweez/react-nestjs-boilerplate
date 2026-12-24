import { Module, type DynamicModule } from '@nestjs/common';
import { DeliveriesPrismaRepository } from '../deliveries/deliveries.prisma-repository.ts';
import { DELIVERIES_REPOSITORY } from '../deliveries/deliveries.repository.ts';
import { EndpointsController } from './endpoints.controller.ts';
import { EndpointsPrismaRepository } from './endpoints.prisma-repository.ts';
import { ENDPOINTS_REPOSITORY } from './endpoints.repository.ts';
import { EndpointsService } from './endpoints.service.ts';

@Module({})
export class EndpointsModule {
  static forRoot(databaseUrl: string): DynamicModule {
    return {
      module: EndpointsModule,
      controllers: [EndpointsController],
      providers: [
        EndpointsService,
        {
          provide: DELIVERIES_REPOSITORY,
          useFactory: () => new DeliveriesPrismaRepository(databaseUrl),
        },
        {
          provide: ENDPOINTS_REPOSITORY,
          useFactory: () => new EndpointsPrismaRepository(databaseUrl),
        },
      ],
    };
  }
}
