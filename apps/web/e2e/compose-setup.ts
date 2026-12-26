// Starts the whole stack from compose.yaml. The ports are the ones a developer's stack uses.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { compose, ROOT } from './compose.ts';
import { BASE } from './env.ts';

export default function setup() {
  const example = parseEnv(readFileSync(join(ROOT, '.env.example'), 'utf8'));
  // The specs read these two. The shell wins over the env file: many sign-ins come from one IP.
  Object.assign(process.env, {
    MCP_URL: example.MCP_URL,
    OIDC_CLIENT_ID: example.OIDC_CLIENT_ID,
    AUTH_RATE_LIMIT: 'false',
    // Also when empty, so the shell of a developer cannot change the run.
    BASE_PATH: BASE,
  });
  const down = () => void compose(['down', '--volumes']);
  down();
  try {
    compose(['up', '--detach', '--build', '--wait', '--wait-timeout', '600']);
    // The settings specs need a test delivery that stays pending. `up --wait` has shown that the
    // worker starts healthy.
    compose(['stop', 'worker']);
  } catch (error) {
    console.error(compose(['logs', '--tail', '50']));
    down();
    throw error;
  }
  return down;
}
