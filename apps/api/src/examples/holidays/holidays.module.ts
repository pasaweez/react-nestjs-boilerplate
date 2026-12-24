import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { holidaysConfig } from './holidays.config.ts';
import { HolidaysController } from './holidays.controller.ts';
import { HolidaysService } from './holidays.service.ts';

/** Requests per client IP. */
export const LIMIT = 20;
export const WINDOW_MS = 10_000;

@Module({
  // ponytail: counts in memory, so each api process has its own count. Two or more need a storage
  // in Redis (ADR-0036).
  imports: [ThrottlerModule.forRoot([{ limit: LIMIT, ttl: WINDOW_MS }])],
  controllers: [HolidaysController],
  providers: [
    {
      provide: HolidaysService,
      useFactory: () => new HolidaysService(holidaysConfig()),
    },
  ],
})
export class HolidaysModule {}
