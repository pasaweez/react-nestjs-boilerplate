// Starts the whole stack from compose.yaml. compose.ts sets its ports and URLs.
// With a base path: a second stack under /shop, and one nginx in front of both.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import {
  compose,
  demoValues,
  ROOT,
  shop,
  shopValues,
  stack,
} from './compose.ts';
import { BASE, FRONT, WEB } from './env.ts';

const PROXY = 'rnb-e2e-front';
const UP = ['up', '--detach', '--build', '--wait', '--wait-timeout', '600'];
const docker = (...args: string[]) =>
  execFileSync('docker', args, { encoding: 'utf8' }).trim();

function down() {
  // First: a network with a container that compose does not own cannot be removed.
  docker('rm', '--force', PROXY);
  shop(['down', '--volumes']);
  compose(['down', '--volumes']);
}

/** The nginx image that the stack uses, with nginx not yet started. */
function startProxy() {
  const image = /image: (nginxinc\/\S+)/.exec(
    readFileSync(join(ROOT, 'compose.yaml'), 'utf8'),
  )![1]!;
  // Redis first: it makes the networks.
  compose(['up', '--detach', '--wait', 'redis']);
  shop(['up', '--detach', '--wait', 'redis']);
  docker(
    'run',
    '--detach',
    '--name',
    PROXY,
    '--network',
    'rnb-e2e_default',
    '--publish',
    `127.0.0.1:${new URL(FRONT).port}:8080`,
    '--volume',
    `${join(import.meta.dirname, 'front.conf')}:/etc/nginx/conf.d/default.conf:ro`,
    '--entrypoint',
    'sleep',
    image,
    'infinity',
  );
  docker('network', 'connect', 'rnb-e2e-shop_default', PROXY);
}

/** Each gateway trusts the one address that the front proxy has on its network. */
function upBehindProxy() {
  startProxy();
  const trusted = (project: string, values: Record<string, string>) =>
    stack(project, {
      ...values,
      GATEWAY_TRUSTED_PROXY: docker(
        'inspect',
        PROXY,
        '--format',
        `{{(index .NetworkSettings.Networks "${project}_default").IPAddress}}`,
      ),
    });
  trusted('rnb-e2e', demoValues)(UP);
  trusted('rnb-e2e-shop', shopValues)([...UP, '--scale', 'worker=0']);
  // nginx finds both gateways by name when it starts.
  docker('exec', PROXY, 'nginx');
}

export default function setup() {
  const example = parseEnv(readFileSync(join(ROOT, '.env.example'), 'utf8'));
  // The specs read these two.
  Object.assign(process.env, {
    MCP_URL: WEB,
    OIDC_CLIENT_ID: example.OIDC_CLIENT_ID,
  });
  down();
  try {
    if (BASE) upBehindProxy();
    else compose(UP);
    // The settings specs need a test delivery that stays pending. `up --wait` has shown that the
    // worker starts healthy.
    compose(['stop', 'worker']);
  } catch (error) {
    console.error(compose(['logs', '--tail', '50']));
    if (BASE) console.error(shop(['logs', '--tail', '50']));
    down();
    throw error;
  }
  return down;
}
