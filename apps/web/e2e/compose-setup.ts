// Starts the whole stack from compose.yaml. compose.ts sets its ports and URLs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { compose, ROOT } from './compose.ts';
import { WEB } from './env.ts';

export default function setup() {
  const example = parseEnv(readFileSync(join(ROOT, '.env.example'), 'utf8'));
  // The specs read these two.
  Object.assign(process.env, {
    MCP_URL: WEB,
    OIDC_CLIENT_ID: example.OIDC_CLIENT_ID,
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
