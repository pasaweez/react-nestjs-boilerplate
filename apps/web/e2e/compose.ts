// `docker compose` for the e2e stack. Its own project name, so `down -v` never touches the volumes
// of a developer's stack. It always reads .env.example, so a local .env cannot change the run.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { BASE, GATEWAY } from './env.ts';

export const ROOT = join(import.meta.dirname, '../../..');

/** The runner of one stack. `env` wins over the env file. */
export const stack =
  (project: string, env: Record<string, string>) =>
  (args: string[], input?: string) =>
    execFileSync(
      'docker',
      [
        'compose',
        '--project-name',
        project,
        '--env-file',
        '.env.example',
        ...args,
      ],
      {
        cwd: ROOT,
        env: { ...process.env, ...env },
        input,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'inherit'],
      },
    );

// Own ports, so a developer's stack can stay up.
export const compose = stack('rnb-e2e', {
  GATEWAY_PORT: new URL(GATEWAY).port,
  OIDC_PORT: '9190',
  OIDC_ISSUER: 'http://oidc.localhost:9190/default',
  PUBLIC_URL: GATEWAY,
  // Also when empty, so the shell of a developer cannot change the run.
  BASE_PATH: BASE,
  // Many sign-ins come from one address.
  AUTH_RATE_LIMIT: 'false',
  GATEWAY_TRUSTED_PROXY: '',
});
