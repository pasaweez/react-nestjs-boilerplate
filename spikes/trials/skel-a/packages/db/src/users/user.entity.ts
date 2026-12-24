import type { Generated, Selectable } from 'kysely';

export interface UsersTable {
  id: Generated<number>;
  name: string;
}
export type User = Selectable<UsersTable>;
