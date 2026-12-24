import {
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

// Hashed first: timingSafeEqual needs equal lengths.
const digest = (value: string) => createHash('sha256').update(value).digest();

/** Every guarded route needs the shared token (ADR-0031). Cookies are never read. */
export class InternalTokenGuard implements CanActivate {
  private readonly expected: Buffer;
  constructor(token: string) {
    this.expected = digest(token);
  }

  canActivate(context: ExecutionContext) {
    const { headers } = context
      .switchToHttp()
      .getRequest<{ headers: IncomingHttpHeaders }>();
    const given = headers['x-internal-token'];
    if (
      typeof given !== 'string' ||
      !timingSafeEqual(digest(given), this.expected)
    )
      throw new UnauthorizedException();
    return true;
  }
}
