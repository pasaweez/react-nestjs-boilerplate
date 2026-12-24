import type { Kysely } from 'kysely';
import type { Database } from '../../database';
import type { UserRepository } from '../../repositories/user.repository';

export function sqliteUserRepository(db: Kysely<Database>): UserRepository {
  return {
    create: (name) => db.insertInto('users').values({ name }).returningAll().executeTakeFirstOrThrow(),
    get: (id) => db.selectFrom('users').selectAll().where('id', '=', id).executeTakeFirst(),
  };
}
