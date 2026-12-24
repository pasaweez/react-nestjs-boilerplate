import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  StandardSchemaValidationPipe,
  UsePipes,
} from '@nestjs/common';
import {
  createWebhookEndpointSchema,
  type CreateWebhookEndpoint,
} from '@repo/schemas';
import { EndpointsService } from './endpoints.service.ts';

/** api passes the session user id as `ownerId`. The internal token guard vouches for it. */
@Controller('owners/:ownerId/webhook-endpoints')
@UsePipes(new StandardSchemaValidationPipe())
export class EndpointsController {
  private readonly endpoints: EndpointsService;
  constructor(@Inject(EndpointsService) endpoints: EndpointsService) {
    this.endpoints = endpoints;
  }

  @Post()
  create(
    @Param('ownerId') ownerId: string,
    @Body({ schema: createWebhookEndpointSchema }) body: CreateWebhookEndpoint,
  ) {
    return this.endpoints.create(ownerId, body);
  }

  @Get()
  list(@Param('ownerId') ownerId: string) {
    return this.endpoints.list(ownerId);
  }

  @Get(':id')
  get(@Param('ownerId') ownerId: string, @Param('id') id: string) {
    return this.endpoints.get(ownerId, id);
  }

  @Get(':id/deliveries')
  deliveries(@Param('ownerId') ownerId: string, @Param('id') id: string) {
    return this.endpoints.listDeliveries(ownerId, id);
  }

  @Post(':id/test')
  @HttpCode(202)
  test(@Param('ownerId') ownerId: string, @Param('id') id: string) {
    return this.endpoints.test(ownerId, id);
  }

  @Delete(':id')
  @HttpCode(204)
  delete(@Param('ownerId') ownerId: string, @Param('id') id: string) {
    return this.endpoints.delete(ownerId, id);
  }
}
