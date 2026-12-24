import {
  Body,
  Controller,
  HttpCode,
  HttpException,
  Inject,
  Post,
  StandardSchemaValidationPipe,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { z } from 'zod';
import { AUTH, type Auth } from '../auth/auth.ts';
import { Public } from '../auth/public.ts';
import { ApiInternalTokenGuard } from './internal-token.guard.ts';

const verifySchema = z.object({ key: z.string().min(1).max(512) });

/** For mcp only. `@Public()` skips the session guard: a session never opens this route. */
@Public()
@ApiExcludeController()
@UseGuards(ApiInternalTokenGuard)
@Controller('internal/api-keys')
@UsePipes(new StandardSchemaValidationPipe())
export class ApiKeysInternalController {
  private readonly auth: Auth;
  constructor(@Inject(AUTH) auth: Auth) {
    this.auth = auth;
  }

  /** A bad key is `userId: null`, so a 401 from here only means a bad internal token. */
  @Post('verify')
  @HttpCode(200)
  async verify(
    @Body({ schema: verifySchema }) { key }: z.infer<typeof verifySchema>,
  ) {
    const result = await this.auth.api.verifyApiKey({ body: { key } });
    if (result.error?.code === 'RATE_LIMITED')
      throw new HttpException('API key rate limit reached', 429);
    return { userId: result.valid ? (result.key?.referenceId ?? null) : null };
  }
}
