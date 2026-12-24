/**
 * `/v1/webhook-endpoints` (private, in openapi.json). A thin gateway: api owns identity, events owns the data
 * (ADR-0031). Each call forwards to events `/internal/endpoints/*` with the internal token and the
 * session's user id. No business logic here.
 */
import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post } from '@nestjs/common';
import type { z } from 'zod';
import type { createEndpointBody, endpointView, endpointWithSecret, testDeliveryBody, updateEndpointBody, deliveryView } from '@repo/schemas';
import { CurrentUser, type RequestAuth } from '../auth/session.guard.js';
import { EventsClient } from './events.client.js';

type Out<S extends z.ZodType> = z.output<S>;

@Controller('v1/webhook-endpoints')
export class WebhookEndpointsController {
  constructor(@Inject(EventsClient) private readonly events: EventsClient) {}

  @Get() list(@CurrentUser() a: RequestAuth): Promise<Out<typeof endpointView>[]> {
    return this.events.listEndpoints(a.userId);
  }
  /** SSRF check runs in events at registration (400 with the SsrfError code). Max 5 per user. */
  @Post() create(@CurrentUser() a: RequestAuth, @Body() b: Out<typeof createEndpointBody>): Promise<Out<typeof endpointWithSecret>> {
    return this.events.createEndpoint(a.userId, b);
  }
  @Patch(':id') update(@CurrentUser() a: RequestAuth, @Param('id') id: string, @Body() b: Out<typeof updateEndpointBody>): Promise<Out<typeof endpointView>> {
    return this.events.updateEndpoint(a.userId, id, b);
  }
  @Delete(':id') @HttpCode(204) remove(@CurrentUser() a: RequestAuth, @Param('id') id: string): Promise<void> {
    return this.events.deleteEndpoint(a.userId, id);
  }
  @Post(':id/rotate-secret') rotate(@CurrentUser() a: RequestAuth, @Param('id') id: string): Promise<Out<typeof endpointWithSecret>> {
    return this.events.rotateSecret(a.userId, id);
  }
  /** K3 "Test delivery is signed and verifiable". events writes one webhook.test Delivery directly. */
  @Post(':id/test') @HttpCode(202) test(@CurrentUser() a: RequestAuth, @Param('id') id: string, @Body() b: Out<typeof testDeliveryBody>): Promise<{ deliveryId: string }> {
    return this.events.sendTest(a.userId, id, b);
  }
  @Get(':id/deliveries') deliveries(@CurrentUser() a: RequestAuth, @Param('id') id: string): Promise<Out<typeof deliveryView>[]> {
    return this.events.listDeliveries(a.userId, id);
  }
}
