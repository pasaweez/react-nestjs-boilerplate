/**
 * `POST /internal/api-keys/verify` for mcp (ADR-0031; 4/4 checks in two-services 2.4).
 * Guarded by the internal token (path prefix rule in SessionGuard). Not in openapi.json.
 */
import { Body, Controller, HttpCode, Inject, Post, UnauthorizedException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { z } from 'zod';
import { AUTH, type Auth } from '../auth/auth.js';

export const verifyApiKeyBody = z.object({ key: z.string().min(10).max(200) });
export const verifyApiKeyResult = z.object({ userId: z.string(), keyId: z.string() });

@ApiExcludeController()
@Controller('internal/api-keys')
export class InternalApiKeysController {
  constructor(@Inject(AUTH) private readonly auth: Auth) {}

  @Post('verify')
  @HttpCode(200)
  async verify(@Body() _body: z.output<typeof verifyApiKeyBody>): Promise<z.output<typeof verifyApiKeyResult>> {
    // const r = await this.auth.api.verifyApiKey({ body: { key } })
    // if (!r.valid || !r.key) throw new UnauthorizedException()   // revoked, disabled, expired, rate-limited: 401
    // return { userId: r.key.userId, keyId: r.key.id }
    void this.auth;
    void UnauthorizedException;
    throw new Error('not implemented');
  }
}
