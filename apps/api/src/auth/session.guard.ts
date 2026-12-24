import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AUTH, type Auth } from './auth.ts';
import { toHeaders } from './headers.ts';
import { IS_PUBLIC } from './public.ts';

export type SessionRequest = FastifyRequest & {
  user: Auth['$Infer']['Session']['user'];
};

/** Global guard: every route is private unless marked `@Public()`. */
@Injectable()
export class SessionGuard implements CanActivate {
  private readonly reflector: Reflector;
  private readonly auth: Auth;
  constructor(
    @Inject(Reflector) reflector: Reflector,
    @Inject(AUTH) auth: Auth,
  ) {
    this.reflector = reflector;
    this.auth = auth;
  }

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const http = context.switchToHttp();
    const request = http.getRequest<SessionRequest>();
    const { headers, response: session } = await this.auth.api.getSession({
      headers: toHeaders(request.headers),
      returnHeaders: true,
    });
    // Better Auth renews an old session here, or clears a dead cookie. The browser needs both.
    const cookies = headers.getSetCookie();
    if (cookies.length)
      http.getResponse<FastifyReply>().header('set-cookie', cookies);
    if (!session) throw new UnauthorizedException();
    request.user = session.user;
    return true;
  }
}
