import { Inject, Injectable } from '@nestjs/common';
import { InternalTokenGuard } from '@repo/nest-common';

export const INTERNAL_TOKEN = Symbol('INTERNAL_TOKEN');

/** For `/internal/*` routes, with `@Public()`: a session never opens them. */
@Injectable()
export class ApiInternalTokenGuard extends InternalTokenGuard {
  constructor(@Inject(INTERNAL_TOKEN) token: string) {
    super(token);
  }
}
