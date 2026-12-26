import {
  All,
  Controller,
  Get,
  Inject,
  Req,
  Res,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AUTH, CLIENT_IP_HEADER, type Auth } from './auth.ts';
import { toHeaders } from './headers.ts';
import { Public } from './public.ts';

/** Hands one request to Better Auth, which does its own session and origin checks. */
async function forward(
  auth: Auth,
  req: RawBodyRequest<FastifyRequest>,
  reply: FastifyReply,
) {
  const headers = toHeaders(req.headers);
  // Direct connection, so the socket address. Behind a proxy, set Fastify `trustProxy`.
  headers.set(CLIENT_IP_HEADER, req.ip);
  const response = await auth.handler(
    new Request(new URL(req.url, auth.options.baseURL), {
      method: req.method,
      headers,
      body: req.rawBody ? new Uint8Array(req.rawBody) : undefined,
    }),
  );
  reply.status(response.status);
  for (const [name, value] of response.headers) {
    if (name !== 'set-cookie') reply.header(name, value);
  }
  const cookies = response.headers.getSetCookie();
  if (cookies.length) reply.header('set-cookie', cookies);
  return reply.send(Buffer.from(await response.arrayBuffer()));
}

/** Passes B/api/auth/* to Better Auth. The global prefix gives `B/api`. */
@Public()
@ApiExcludeController()
@Controller('auth')
export class AuthController {
  private readonly auth: Auth;
  constructor(@Inject(AUTH) auth: Auth) {
    this.auth = auth;
  }

  @All('*')
  handle(
    @Req() req: RawBodyRequest<FastifyRequest>,
    @Res() reply: FastifyReply,
  ) {
    return forward(this.auth, req, reply);
  }
}

/**
 * Authorization server metadata at the root, where RFC 8414 puts it for an issuer with a path.
 * The wildcard stops at this name: protected resource metadata belongs to mcp.
 * Better Auth answers 404 to any path but its own.
 */
@Public()
@ApiExcludeController()
@Controller('.well-known')
export class WellKnownController {
  private readonly auth: Auth;
  constructor(@Inject(AUTH) auth: Auth) {
    this.auth = auth;
  }

  @Get('oauth-authorization-server/*')
  handle(
    @Req() req: RawBodyRequest<FastifyRequest>,
    @Res() reply: FastifyReply,
  ) {
    return forward(this.auth, req, reply);
  }
}
