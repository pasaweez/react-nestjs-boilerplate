import type { Kysely } from 'kysely';
import type { Database } from '../../database';
import type { WatchAreaRepository } from '../../repositories/watch-area.repository';

export function sqliteWatchAreaRepository(db: Kysely<Database>): WatchAreaRepository {
  return {
    create: (area) => db.insertInto('watch_areas').values(area).returningAll().executeTakeFirstOrThrow(),
    get: (id) => db.selectFrom('watch_areas').selectAll().where('id', '=', id).executeTakeFirst(),
    listByUser: (userId) => db.selectFrom('watch_areas').selectAll().where('userId', '=', userId).orderBy('id').execute(),
    listAll: () => db.selectFrom('watch_areas').selectAll().orderBy('id').execute(),
  };
}
