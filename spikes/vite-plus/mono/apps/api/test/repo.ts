import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRepo, type Repo } from '@rnb/db';

let n = 0;
export async function freshRepo(): Promise<Repo> {
  if ((process.env.DB_TYPE ?? 'sqlite') === 'mongodb') {
    return createRepo(
      'mongodb',
      process.env.MONGO_URL as string,
      `t${process.pid}_${Date.now()}_${n++}`,
    );
  }
  return createRepo(
    'sqlite',
    join(mkdtempSync(join(tmpdir(), 'rnb-')), 'test.sqlite'),
  );
}
