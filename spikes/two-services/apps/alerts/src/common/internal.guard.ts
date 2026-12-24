// Every alerts HTTP route is internal: shared token or 401 (ADR-0031).
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { config } from "../config.js";
@Injectable()
export class InternalGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) { if (ctx.switchToHttp().getRequest().headers["x-internal-token"] !== config.internalToken) throw new UnauthorizedException(); return true; }
}
