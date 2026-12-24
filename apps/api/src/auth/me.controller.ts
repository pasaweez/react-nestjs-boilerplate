import { Controller, Get, Req } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { meSchema, type Me } from '@repo/schemas';
import { ApiDoc } from '../docs/api-doc.ts';
import type { SessionRequest } from './session.guard.ts';

@ApiTags('private')
@ApiCookieAuth()
@Controller('v1/me')
export class MeController {
  @Get()
  @ApiDoc({
    id: 'getMe',
    summary: 'The signed-in user',
    description: 'Returns the id and email of the session user.',
    response: meSchema,
    errors: [401],
  })
  me(@Req() { user }: SessionRequest): Me {
    return { id: user.id, email: user.email };
  }
}
