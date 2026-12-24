import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  StandardSchemaValidationPipe,
  UsePipes,
} from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  createdWebhookEndpointSchema,
  createWebhookEndpointSchema,
  webhookDeliveryViewSchema,
  webhookEndpointIdSchema,
  webhookEndpointViewSchema,
  webhookTestResultSchema,
  type CreatedWebhookEndpoint,
  type CreateWebhookEndpoint,
  type WebhookDeliveryView,
  type WebhookEndpointView,
  type WebhookTestResult,
} from '@repo/schemas';
import { z } from 'zod';
import type { SessionRequest } from '../auth/session.guard.ts';
import { ApiDoc, openApiSchema } from '../docs/api-doc.ts';
import { EventsClient } from './events-client.ts';

/** `:id` goes into the events URL path, so `..` must never get through. */
const path = (id: string) => {
  if (!webhookEndpointIdSchema.safeParse(id).success)
    throw new NotFoundException();
  return `/${id}`;
};

// `@ApiParam` only: a schema on `@Param` would turn the 404 for a bad id into a 400.
const ApiId = () =>
  ApiParam({
    name: 'id',
    schema: openApiSchema(webhookEndpointIdSchema, 'input'),
  });

@ApiTags('private')
@ApiCookieAuth()
@Controller('v1/webhook-endpoints')
@UsePipes(new StandardSchemaValidationPipe())
export class WebhookEndpointsController {
  private readonly events: EventsClient;
  constructor(@Inject(EventsClient) events: EventsClient) {
    this.events = events;
  }

  @Post()
  @ApiDoc({
    id: 'createWebhookEndpoint',
    summary: 'Add a webhook endpoint',
    description: 'The signing secret is in this response only.',
    status: 201,
    response: createdWebhookEndpointSchema,
    errors: [400, 401, 409, 502],
  })
  @ApiBody({ schema: openApiSchema(createWebhookEndpointSchema, 'input') })
  create(
    @Req() { user }: SessionRequest,
    @Body({ schema: createWebhookEndpointSchema }) body: CreateWebhookEndpoint,
  ) {
    return this.events.webhookEndpoints<CreatedWebhookEndpoint>(
      user.id,
      'POST',
      '',
      body,
    );
  }

  @Get()
  @ApiDoc({
    id: 'listWebhookEndpoints',
    summary: 'List your webhook endpoints',
    description: 'Secrets are not included.',
    response: z.array(webhookEndpointViewSchema),
    errors: [401, 502],
  })
  list(@Req() { user }: SessionRequest) {
    return this.events.webhookEndpoints<WebhookEndpointView[]>(user.id, 'GET');
  }

  @Get(':id')
  @ApiDoc({
    id: 'getWebhookEndpoint',
    summary: 'One webhook endpoint',
    description: 'The secret is not included.',
    response: webhookEndpointViewSchema,
    errors: [401, 404, 502],
  })
  @ApiId()
  get(@Req() { user }: SessionRequest, @Param('id') id: string) {
    return this.events.webhookEndpoints<WebhookEndpointView>(
      user.id,
      'GET',
      path(id),
    );
  }

  @Get(':id/deliveries')
  @ApiDoc({
    id: 'listWebhookDeliveries',
    summary: 'Recent deliveries of one endpoint',
    description:
      'Newest first, at most 50. Old finished deliveries are removed.',
    response: z.array(webhookDeliveryViewSchema),
    errors: [401, 404, 502],
  })
  @ApiId()
  deliveries(@Req() { user }: SessionRequest, @Param('id') id: string) {
    return this.events.webhookEndpoints<WebhookDeliveryView[]>(
      user.id,
      'GET',
      `${path(id)}/deliveries`,
    );
  }

  @Post(':id/test')
  @HttpCode(202)
  @ApiDoc({
    id: 'testWebhookEndpoint',
    summary: 'Send a test delivery',
    description: 'Queues one `webhook.test` event to this endpoint.',
    status: 202,
    response: webhookTestResultSchema,
    errors: [401, 404, 409, 502],
  })
  @ApiId()
  test(@Req() { user }: SessionRequest, @Param('id') id: string) {
    return this.events.webhookEndpoints<WebhookTestResult>(
      user.id,
      'POST',
      `${path(id)}/test`,
    );
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiDoc({
    id: 'deleteWebhookEndpoint',
    summary: 'Delete a webhook endpoint',
    description: 'Its deliveries are removed too.',
    status: 204,
    errors: [401, 404, 502],
  })
  @ApiId()
  delete(@Req() { user }: SessionRequest, @Param('id') id: string) {
    return this.events.webhookEndpoints<void>(user.id, 'DELETE', path(id));
  }
}
