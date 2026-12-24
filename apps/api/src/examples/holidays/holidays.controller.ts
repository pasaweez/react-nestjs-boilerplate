import {
  Controller,
  Get,
  Inject,
  Query,
  StandardSchemaValidationPipe,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  holidaysQuerySchema,
  holidaysSchema,
  type HolidaysQuery,
} from '@repo/schemas';
import { Public } from '../../auth/public.ts';
import { ApiDoc, openApiSchema } from '../../docs/api-doc.ts';
import { HolidaysService } from './holidays.service.ts';

@Public()
// Public routes have no session to count by, so the limit is per client IP.
@UseGuards(ThrottlerGuard)
@ApiTags('public')
@Controller('v1/public/holidays')
@UsePipes(new StandardSchemaValidationPipe())
export class HolidaysController {
  private readonly holidays: HolidaysService;
  constructor(@Inject(HolidaysService) holidays: HolidaysService) {
    this.holidays = holidays;
  }

  @Get()
  @ApiDoc({
    id: 'listHolidays',
    summary: 'Public holidays of one year',
    description:
      'Nationwide holidays only, for the country this server is set to. Show `notice` next to the data.',
    response: holidaysSchema,
    errors: [400, 429, 503],
  })
  @ApiQuery({
    name: 'year',
    required: true,
    description: 'The calendar year.',
    schema: openApiSchema(holidaysQuerySchema.shape.year, 'output'),
  })
  list(@Query({ schema: holidaysQuerySchema }) { year }: HolidaysQuery) {
    return this.holidays.list(year);
  }
}
