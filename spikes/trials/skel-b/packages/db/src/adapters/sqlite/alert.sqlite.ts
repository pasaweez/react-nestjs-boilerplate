import type { Kysely } from 'kysely';
import type { Database } from '../../database';
import type { AlertRepository } from '../../repositories/alert.repository';

export function sqliteAlertRepository(db: Kysely<Database>): AlertRepository {
  return {
    insert: (areaId, quakeId) =>
      db.insertInto('alerts').values({ areaId, quakeId, createdAt: new Date().toISOString() }).returningAll().executeTakeFirstOrThrow(),
    listByArea: (areaId) => db.selectFrom('alerts').selectAll().where('areaId', '=', areaId).orderBy('id').execute(),
  };
}
