import type { Kysely } from 'kysely';
import type { Database } from '../../database';
import type { QuakeRepository } from '../../repositories/quake.repository';

export function sqliteQuakeRepository(db: Kysely<Database>): QuakeRepository {
  return {
    insert: (quake) => db.insertInto('quakes').values(quake).returningAll().executeTakeFirstOrThrow(),
    get: (id) => db.selectFrom('quakes').selectAll().where('id', '=', id).executeTakeFirst(),
    listRecent: (limit) => db.selectFrom('quakes').selectAll().orderBy('time', 'desc').limit(limit).execute(),
  };
}
