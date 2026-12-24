// Global default-deny guard (ADR-0030). Order: /internal/* -> shared token only; @Public() -> pass, no session lookup; else session.
import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { IS_PUBLIC } from "./public.decorator.js";
import { config } from "../config.js";
export const AUTH = Symbol("AUTH");
export const GUARD_STATS = { getSession: 0 };
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(Reflector) private reflector: Reflector, @Inject(AUTH) private auth: any) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const url: string = req.raw?.url ?? req.url;
    if (url.startsWith("/internal/") || url === "/internal") {
      if (req.headers["x-internal-token"] !== config.internalToken) throw new UnauthorizedException("internal token required");
      return true;
    }
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    GUARD_STATS.getSession++;
    const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") h.set(k, v);
    const s = await this.auth.api.getSession({ headers: h }).catch(() => null);
    if (!s) throw new UnauthorizedException();
    req.user = { id: s.user.id };
    return true;
  }
}
