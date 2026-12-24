import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertWebhookUrl, SsrfError } from '@repo/nest-common';
import {
  eventCatalog,
  MAX_WEBHOOK_ENDPOINTS,
  webhookEndpointIdSchema,
  type CreatedWebhookEndpoint,
  type CreateWebhookEndpoint,
  type WebhookDeliveryView,
  type WebhookEndpointView,
} from '@repo/schemas';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  DELIVERIES_REPOSITORY,
  type DeliveriesRepository,
} from '../deliveries/deliveries.repository.ts';
import {
  ENDPOINTS_REPOSITORY,
  type Endpoint,
  type EndpointsRepository,
} from './endpoints.repository.ts';

/** How many deliveries one list returns. */
const LISTED = 50;

const view = (e: Endpoint): WebhookEndpointView => ({
  id: e.id,
  url: e.url,
  eventTypes: e.eventTypes,
  active: e.active,
  disabledAt: e.disabledAt?.toISOString() ?? null,
  createdAt: e.createdAt.toISOString(),
});

@Injectable()
export class EndpointsService {
  private readonly repository: EndpointsRepository;
  private readonly deliveries: DeliveriesRepository;
  constructor(
    @Inject(ENDPOINTS_REPOSITORY) repository: EndpointsRepository,
    @Inject(DELIVERIES_REPOSITORY) deliveries: DeliveriesRepository,
  ) {
    this.repository = repository;
    this.deliveries = deliveries;
  }

  async create(
    ownerId: string,
    { url, eventTypes }: CreateWebhookEndpoint,
  ): Promise<CreatedWebhookEndpoint> {
    try {
      await assertWebhookUrl(url);
    } catch (error) {
      if (!(error instanceof SsrfError)) throw error;
      // The code only: the detail can hold an internal address.
      throw new BadRequestException(`URL refused: ${error.code}`);
    }
    await this.assertRoom(ownerId, MAX_WEBHOOK_ENDPOINTS - 1);
    const secret = `whsec_${randomBytes(32).toString('base64')}`;
    const created = await this.repository.create({
      ownerId,
      url,
      eventTypes,
      secrets: [secret],
    });
    // Count again: parallel creates can all pass the first check.
    try {
      await this.assertRoom(ownerId, MAX_WEBHOOK_ENDPOINTS);
    } catch (error) {
      await this.repository.delete(ownerId, created.id);
      throw error;
    }
    return { ...view(created), secret };
  }

  async list(ownerId: string) {
    return (await this.repository.list(ownerId)).map(view);
  }

  async get(ownerId: string, id: string) {
    const found =
      webhookEndpointIdSchema.safeParse(id).success &&
      (await this.repository.find(ownerId, id));
    if (!found) throw new NotFoundException();
    return view(found);
  }

  /** `webhook.test`: written straight here, with no api outbox row. */
  async test(ownerId: string, id: string) {
    const endpoint = await this.get(ownerId, id);
    if (!endpoint.active) throw new ConflictException('Endpoint is disabled');
    // Stops a user from flooding their URL and the Delivery collection. 409, because api passes it
    // on. ponytail: check then insert, so parallel calls can pass together. Use the rate limit of
    // capability 11 when it lands.
    if (await this.deliveries.hasPendingTest(endpoint.id))
      throw new ConflictException('A test delivery is still pending');
    const def = eventCatalog['webhook.test'];
    const data = def.data.parse({
      endpointId: endpoint.id,
      message: 'Test delivery',
    });
    const webhookId = `msg_${randomUUID()}`;
    await this.deliveries.insert({
      webhookId,
      eventId: randomUUID(),
      eventType: 'webhook.test',
      eventKey: `webhook.test:${def.key(data)}`,
      endpointId: endpoint.id,
      ownerId,
      payload: {
        type: 'webhook.test',
        timestamp: new Date().toISOString(),
        data,
      },
    });
    return { webhookId };
  }

  /** The newest deliveries of one endpoint. 404 for another owner's. */
  async listDeliveries(
    ownerId: string,
    id: string,
  ): Promise<WebhookDeliveryView[]> {
    const endpoint = await this.get(ownerId, id);
    const rows = await this.deliveries.listNewest(endpoint.id, LISTED);
    return rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      deliveredAt: row.deliveredAt?.toISOString() ?? null,
    }));
  }

  async delete(ownerId: string, id: string) {
    const deleted =
      webhookEndpointIdSchema.safeParse(id).success &&
      (await this.repository.delete(ownerId, id));
    if (!deleted) throw new NotFoundException();
  }

  // ponytail: count, insert, count again. Parallel creates may all be refused, but the cap is never
  // passed. A per-owner counter document would fix the false refusals if they matter.
  private async assertRoom(ownerId: string, max: number) {
    if ((await this.repository.count(ownerId)) > max)
      throw new ConflictException(`At most ${MAX_WEBHOOK_ENDPOINTS} endpoints`);
  }
}
