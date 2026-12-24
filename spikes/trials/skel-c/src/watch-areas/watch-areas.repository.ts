import { Inject, Injectable } from '@nestjs/common';
import type { Kysely } from 'kysely';
import { DB, type Database } from '../database/database';
import type { NewWatchArea } from './watch-areas.entity';

@Injectable()
export class WatchAreasRepository {
  constructor(@Inject(DB) private readonly db: Kysely<Database>) {}

  create(area: NewWatchArea) {
    return this.db.insertInto('watch_areas').values(area).returningAll().executeTakeFirstOrThrow();
  }

  get(id: number) {
    return this.db.selectFrom('watch_areas').selectAll().where('id', '=', id).executeTakeFirst();
  }

  listByUser(userId: number) {
    return this.db.selectFrom('watch_areas').selectAll().where('userId', '=', userId).orderBy('id').execute();
  }

  listAll() {
    return this.db.selectFrom('watch_areas').selectAll().orderBy('id').execute();
  }
}
