import type { UserRepository } from '@rnb/db';
import type { CreateUserDto } from '../dto/users.dto';

export function createUsersService(users: UserRepository) {
  return {
    create: (dto: CreateUserDto) => users.create(dto.name),
    get: (id: number) => users.get(id),
  };
}
