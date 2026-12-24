import type { User } from './user.entity';

export interface UserRepository {
  create(name: string): Promise<User>;
  get(id: number): Promise<User | undefined>;
}
