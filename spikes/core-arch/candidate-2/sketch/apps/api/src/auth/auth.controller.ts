/**
 * Better Auth catch-all (P3 pattern from spikes/two-services): builds a Fetch Request and calls auth.handler.
 * Also serves `/.well-known/oauth-authorization-server/api/auth` (MCP AS metadata) through the same handler.
 * Excluded from openapi.json (@ApiExcludeController); listed in the K5 exclusion set.
 */
import { All, Controller, Inject, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { AUTH, type Auth } from './auth.js';
import { Public } from './session.guard.js';

/** Fetch's Request rejects TRACE and other verbs Nest's @All registers (two-services 2.3): answer 405. */
export const FETCH_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);

@ApiExcludeController()
@Controller()
export class AuthController {
  constructor(@Inject(AUTH) private readonly auth: Auth) {}

  @Public()
  @All(['api/auth/*', '.well-known/oauth-authorization-server/api/auth'])
  async handle(@Req() _req: unknown, @Res() _res: unknown): Promise<void> {
    // if (!FETCH_METHODS.has(req.method)) return res.status(405).send()
    // headers[CLIENT_IP_HEADER] = req.ip                 // overwrite: trustProxy already applied (sec-hardening 3.3)
    // const request = new Request(absoluteUrl(req), { method, headers, body: req.rawBody })   // P3: rawBody works for JSON and urlencoded
    // const response = await this.auth.handler(request); copy status, headers (multi Set-Cookie), body
    void this.auth;
    throw new Error('not implemented');
  }
}
