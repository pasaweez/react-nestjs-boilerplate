import type { Kysely } from 'kysely';
import { createRepos, type Database } from '@rnb/db';
import { matchQuakeJob } from './features/match-quake/match-quake.job';
import { createRegistry } from './shared/registry';

export function createWorker(db: Kysely<Database>) {
  const repos = createRepos(db);
  const registry = createRegistry();
  registry.register('match-quake', matchQuakeJob(repos));
  return { runJob: registry.run, jobNames: registry.names };
}
