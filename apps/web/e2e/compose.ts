// `docker compose` for the e2e stack. Its own project name, so `down -v` never touches the volumes
// of a developer's stack. It always reads .env.example, so a local .env cannot change the run.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  BASE,
  GATEWAY,
  SHOP,
  SHOP_GATEWAY,
  WEB as PUBLIC_URL,
} from './env.ts';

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
const values = (gateway: string, oidcPort: string, basePath: string) => ({
  GATEWAY_PORT: new URL(gateway).port,
  OIDC_PORT: oidcPort,
  OIDC_ISSUER: `http://oidc.localhost:${oidcPort}/default`,
  PUBLIC_URL,
  // Also when empty, so the shell of a developer cannot change the run.
  BASE_PATH: basePath,
  // Off without a base path: many sign-ins come from one address.
  AUTH_RATE_LIMIT: String(Boolean(BASE)),
  GATEWAY_TRUSTED_PROXY: '',
});
export const demoValues = values(GATEWAY, '9190', BASE);
export const shopValues = values(SHOP_GATEWAY, '9191', SHOP);

export const compose = stack('rnb-e2e', demoValues);
export const shop = stack('rnb-e2e-shop', shopValues);
