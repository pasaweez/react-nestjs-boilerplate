import { Inject, Injectable } from '@nestjs/common';
import type { Kysely } from 'kysely';
import { DB, type Database } from '../database/database';

@Injectable()
export class UsersRepository {
  constructor(@Inject(DB) private readonly db: Kysely<Database>) {}

  create(name: string) {
    return this.db.insertInto('users').values({ name }).returningAll().executeTakeFirstOrThrow();
  }

  get(id: number) {
    return this.db.selectFrom('users').selectAll().where('id', '=', id).executeTakeFirst();
  }
}
