import { Inject, Injectable } from '@nestjs/common';
import type { Kysely } from 'kysely';
import { DB, type Database } from '../database/database';

@Injectable()
export class AlertsRepository {
  constructor(@Inject(DB) private readonly db: Kysely<Database>) {}

  insert(areaId: number, quakeId: number) {
    return this.db
      .insertInto('alerts')
      .values({ areaId, quakeId, createdAt: new Date().toISOString() })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  listByArea(areaId: number) {
    return this.db.selectFrom('alerts').selectAll().where('areaId', '=', areaId).orderBy('id').execute();
  }
}
