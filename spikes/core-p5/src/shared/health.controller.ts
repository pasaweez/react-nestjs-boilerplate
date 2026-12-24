import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiProperty } from '@nestjs/swagger';

export class HealthDto {
  @ApiProperty() ok!: boolean;
}

@Controller('health')
export class HealthController {
  @Get()
  @ApiOkResponse({ type: HealthDto })
  get(): HealthDto {
    return { ok: true };
  }
}
