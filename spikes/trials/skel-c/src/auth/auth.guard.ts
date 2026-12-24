import { type CanActivate, type ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { UsersRepository } from '../users/users.repository';

/** Fake auth: `Authorization: Bearer <user id>`. Sets `request.userId`. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(UsersRepository) private readonly users: UsersRepository) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const match = /^Bearer (\d+)$/.exec(req.headers.authorization ?? '');
    const user = match ? await this.users.get(Number(match[1])) : undefined;
    if (!user) throw new UnauthorizedException();
    req.userId = user.id;
    return true;
  }
}
