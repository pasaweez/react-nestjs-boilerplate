/**
 * Global default-deny guard (ADR-0030; 0 of 43 routes public by mistake, two-services 2.3).
 * Decision is a pure function of (path, public flag, credentials); the guard only fetches inputs.
 */
import { applyDecorators, createParamDecorator, Inject, Injectable, SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiSecurity } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import type { UserId } from '@repo/schemas';
import { AUTH, type Auth } from './auth.js';
import { CONFIG } from '../config.module.js';
import type { Config } from '../config.js';

const IS_PUBLIC = Symbol('isPublic');

/**
 * Opt a route out of the session check. Also marks the OpenAPI operation `security: []`, so the
 * K2 test reads "public or not" from openapi.json alone.
 * TODO: confirm @nestjs/swagger 12 emits an empty requirement for `ApiSecurity` with no names; else
 * write `security: []` in spec.ts from this same metadata.
 */
export const Public = () => applyDecorators(SetMetadata(IS_PUBLIC, true), ApiSecurity({} as never));

/** Set on the request by the guard. */
export interface RequestAuth {
  readonly userId: UserId;
}
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestAuth => {
  return ctx.switchToHttp().getRequest().auth;
});

export type GuardDecision = 'allow' | 'internal_token' | 'session' | 'deny';

/** Pure. `/internal` (case-sensitive, Fastify does not merge slashes, two-services 2.3) needs the token only. */
export function decide(path: string, isPublic: boolean): Exclude<GuardDecision, 'deny'> {
  if (path === '/internal' || path.startsWith('/internal/')) return 'internal_token';
  if (isPublic) return 'allow';
  return 'session';
}

export const tokenMatches = (given: string | undefined, expected: string): boolean =>
  given !== undefined && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    // const req = ctx.switchToHttp().getRequest<FastifyRequest>()
    // const isPublic = this.reflector.getAllAndOverride(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]) === true
    // switch (decide(req.routeOptions.url ?? req.url, isPublic)):
    //   'internal_token': if (!tokenMatches(req.headers['x-internal-token'], config.INTERNAL_TOKEN)) throw 401; return true
    //   'allow': return true                               // 0 session lookups on public routes
    //   'session': s = await auth.api.getSession({ headers: toFetchHeaders(req.headers) }); if (!s) throw 401 (no body data)
    //              req.auth = { userId: s.user.id as UserId }; return true
    void this.reflector;
    void this.auth;
    void this.config;
    throw new Error('not implemented');
  }
}
