import BetterSqlite3 from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { Global, Module } from '@nestjs/common';
import { Kysely, SqliteDialect } from 'kysely';
import { config } from '../config';
import { DB, type Database } from './database';

@Global()
@Module({
  providers: [
    {
      provide: DB,
      useFactory: () => {
        const sqlite = new BetterSqlite3(config.dbFile);
        sqlite.exec(readFileSync(new URL('./migrations/0001_init.sql', import.meta.url), 'utf8'));
        return new Kysely<Database>({ dialect: new SqliteDialect({ database: sqlite }) });
      },
    },
  ],
  exports: [DB],
})
export class DatabaseModule {}
