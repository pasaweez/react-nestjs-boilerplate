import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';

@Injectable()
export class BearerGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const h = ctx.switchToHttp().getRequest().headers.authorization;
    if (h !== 'Bearer demo') throw new UnauthorizedException({ error: 'unauthorized' });
    return true;
  }
}
