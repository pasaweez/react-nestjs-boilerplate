import { Inject, Injectable } from '@nestjs/common';
import type { Kysely } from 'kysely';
import { DB, type Database } from '../database/database';
import type { NewQuake } from './quakes.entity';

@Injectable()
export class QuakesRepository {
  constructor(@Inject(DB) private readonly db: Kysely<Database>) {}

  insert(quake: NewQuake) {
    return this.db.insertInto('quakes').values(quake).returningAll().executeTakeFirstOrThrow();
  }

  get(id: number) {
    return this.db.selectFrom('quakes').selectAll().where('id', '=', id).executeTakeFirst();
  }

  listRecent(limit: number) {
    return this.db.selectFrom('quakes').selectAll().orderBy('time', 'desc').limit(limit).execute();
  }
}
