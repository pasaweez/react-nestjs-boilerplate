import { type ArgumentsHost, BadRequestException, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly host: HttpAdapterHost) {}
  catch(err: any, argumentsHost: ArgumentsHost) {
    const status: number = err instanceof HttpException ? err.getStatus() : (err?.status ?? err?.statusCode ?? 500);
    let body: unknown;
    if (status === 400) {
      const r = err instanceof HttpException ? (err.getResponse() as any) : null;
      body = r?.errors ? { errors: r.errors } : { errors: [{ field: '', message: 'invalid JSON' }] };
    } else if (status === 401) body = { error: 'unauthorized' };
    else if (status === 404) body = { error: 'not_found' };
    else if (status === 429) body = { error: 'rate_limited' };
    else return this.host.httpAdapter.reply(argumentsHost.switchToHttp().getResponse(), { error: 'internal' }, 500);
    this.host.httpAdapter.reply(argumentsHost.switchToHttp().getResponse(), body, status);
  }
}

export const validationExceptionFactory = (errors: { property: string; constraints?: Record<string, string> }[]) =>
  new BadRequestException({ errors: errors.map((e) => ({ field: e.property, message: Object.values(e.constraints ?? {})[0] ?? 'invalid' })) });
