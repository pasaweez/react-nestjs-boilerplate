import { Injectable } from '@nestjs/common';
import pg from 'pg';

@Injectable()
export class DbService {
  readonly pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:spike@127.0.0.1:55433/spike', max: 10 });
}
