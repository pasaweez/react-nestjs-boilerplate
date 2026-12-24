import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { healthSchema, type Health } from '@repo/schemas';
import { Public } from '../auth/public.ts';
import { ApiDoc } from '../docs/api-doc.ts';

@Public()
@ApiTags('public')
@Controller('health')
export class HealthController {
  @Get()
  @ApiDoc({
    id: 'getHealth',
    summary: 'Health check',
    description: 'Answers when the API process serves requests.',
    response: healthSchema,
  })
  health(): Health {
    return { status: 'ok' };
  }
}
