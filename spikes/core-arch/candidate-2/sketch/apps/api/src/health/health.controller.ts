/**
 * GET /health (public, in openapi.json). 200 when SQLite answers `SELECT 1` and Redis answers PING;
 * 503 with the failing part otherwise. K6 "Container restart": after Redis comes back, ioredis
 * reconnects, the JobRunner reconciles schedulers on 'ready', and this returns 200 again.
 */
import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/session.guard.js';

@Controller('health')
export class HealthController {
  @Public()
  @Get()
  async health(): Promise<{ status: 'ok'; db: 'ok'; redis: 'ok' }> {
    throw new Error('not implemented');
  }
}
