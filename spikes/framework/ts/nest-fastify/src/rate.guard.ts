import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

@Injectable()
export class RateGuard extends ThrottlerGuard {
  protected async shouldSkip(_ctx: ExecutionContext) { return process.env.RATE_LIMIT === 'off'; }
}
