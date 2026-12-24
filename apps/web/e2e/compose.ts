// `docker compose` for the e2e stack. Its own project name, so `down -v` never touches the volumes
// of a developer's stack. It always reads .env.example, so a local .env cannot change the run.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export const ROOT = join(import.meta.dirname, '../../..');

export const compose = (args: string[], input?: string) =>
  execFileSync(
    'docker',
    [
      'compose',
      '--project-name',
      'rnb-e2e',
      '--env-file',
      '.env.example',
      ...args,
    ],
    {
      cwd: ROOT,
      input,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'inherit'],
    },
  );
