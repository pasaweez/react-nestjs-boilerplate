// apps/api/src/common/{session.guard,public.decorator}.ts
import { applyDecorators, type CanActivate, type ExecutionContext, SetMetadata } from '@nestjs/common';
import { ApiExtension } from '@nestjs/swagger';

export const IS_PUBLIC = 'isPublic';
/** One decorator drives both the guard and the spec (x-public), so the K2 test reads the spec. */
export const Public = () => applyDecorators(SetMetadata(IS_PUBLIC, true), ApiExtension('x-public', true));

export class SessionGuard implements CanActivate {
  canActivate(context: ExecutionContext): Promise<boolean> {
    // route pattern (request.routeOptions.url), not the raw URL:
    //  '/internal/' prefix -> timing-safe compare of x-internal-token; nothing else counts
    //  IS_PUBLIC metadata  -> true, no session lookup
    //  else auth.api.getSession(headers) -> set request.user | 401
    throw new Error('not implemented');
  }
}
