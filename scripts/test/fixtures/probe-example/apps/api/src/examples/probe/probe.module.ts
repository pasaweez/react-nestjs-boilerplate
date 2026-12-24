import { Controller, Get, Module } from '@nestjs/common';
import { probeSchema } from '@repo/schemas';
import { ApiDoc } from '../../docs/api-doc.ts';

@Controller('v1/probe')
class ProbeController {
  @Get()
  @ApiDoc({
    id: 'getProbe',
    summary: 'Probe',
    description: 'Test only.',
    response: probeSchema,
  })
  get() {
    return probeSchema.parse({ id: 'probe' });
  }
}

@Module({ controllers: [ProbeController] })
export class ProbeModule {}
