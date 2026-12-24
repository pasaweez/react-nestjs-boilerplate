import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Req,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { connectedAppSchema } from '@repo/schemas';
import { z } from 'zod';
import type { SessionRequest } from '../auth/session.guard.ts';
import { ApiDoc } from '../docs/api-doc.ts';
import {
  CONNECTED_APPS_REPOSITORY,
  type ConnectedAppsRepository,
} from './connected-apps.repository.ts';

@ApiTags('private')
@ApiCookieAuth()
@Controller('v1/connected-apps')
export class ConnectedAppsController {
  private readonly apps: ConnectedAppsRepository;
  constructor(
    @Inject(CONNECTED_APPS_REPOSITORY) apps: ConnectedAppsRepository,
  ) {
    this.apps = apps;
  }

  @Get()
  @ApiDoc({
    id: 'listConnectedApps',
    summary: 'Apps you gave access to',
    description: 'One entry for each OAuth consent of the session user.',
    response: z.array(connectedAppSchema),
    errors: [401],
  })
  list(@Req() { user }: SessionRequest) {
    return this.apps.list(user.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiDoc({
    id: 'revokeConnectedApp',
    summary: 'Revoke an app',
    description:
      'Deletes the consent and the refresh tokens. An access token already issued works until it expires.',
    status: 204,
    errors: [401, 404],
  })
  async revoke(@Req() { user }: SessionRequest, @Param('id') id: string) {
    if (!(await this.apps.revoke(user.id, id))) throw new NotFoundException();
  }
}
