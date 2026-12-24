import { Inject, Injectable } from '@nestjs/common';
import type { CreateUserDto } from './users.dto';
import { UsersRepository } from './users.repository';

@Injectable()
export class UsersService {
  constructor(@Inject(UsersRepository) private readonly users: UsersRepository) {}

  create(dto: CreateUserDto) {
    return this.users.create(dto.name);
  }

  get(id: number) {
    return this.users.get(id);
  }
}
