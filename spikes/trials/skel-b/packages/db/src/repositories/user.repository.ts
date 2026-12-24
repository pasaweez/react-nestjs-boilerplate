import type { User } from '../entities/user.entity';

export interface UserRepository {
  create(name: string): Promise<User>;
  get(id: number): Promise<User | undefined>;
}
