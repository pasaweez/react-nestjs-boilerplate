// compose.external-mongo.yaml: a webhook is delivered with a replica set outside the stack.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, stack } from './compose.ts';
import { BASE, COMPOSE } from './env.ts';

test.skip(!COMPOSE || Boolean(BASE), 'needs pnpm test:e2e:compose');

const PROJECT = 'rnb-e2e-mongo';
const e2e = (name: string) => `apps/web/e2e/external-mongo.${name}`;
const FILES = ['compose.yaml', 'compose.external-mongo.yaml', e2e('join.yaml')];

// Runs in the events container: it has no published port.
const DRIVE = `
const call = async (path, body) => {
  const r = await fetch('http://127.0.0.1:3002/owners/e2e/webhook-endpoints' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'x-internal-token': process.env.INTERNAL_TOKEN, ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  return { code: r.status, data: await r.json() };
};
const { data: { id } } = await call('', { url: 'https://192.31.196.20:8443/hook', eventTypes: [] });
const sent = await call('/' + id + '/test', '');
let row;
for (let i = 0; i < 60; i++) {
  [row] = (await call('/' + id + '/deliveries')).data;
  if (row && row.status !== 'pending') break;
  await new Promise((done) => setTimeout(done, 500));
}
console.log(JSON.stringify({
  test: sent.code,
  status: row?.status,
  attempts: row?.attempts,
  response: row?.attemptLog[0]?.statusCode,
}));
`;

test('a webhook is delivered with an external MongoDB', () => {
  test.setTimeout(300_000);
  const compose = readFileSync(join(ROOT, 'compose.yaml'), 'utf8');
  const certs = mkdtempSync(join(tmpdir(), 'rnb-e2e-certs-'));
  const env = {
    CERT_DIR: certs,
    MONGO_URL: 'mongodb://cluster:27017/events?replicaSet=rs0',
    MONGO_IMAGE: /image: (mongo:\S+)/.exec(compose)![1],
    NGINX_IMAGE: /image: (nginxinc\/\S+)/.exec(compose)![1],
  };
  const run = stack(PROJECT, env);
  const product = (args: string[], input?: string) =>
    run([...FILES.flatMap((file) => ['-f', file]), ...args], input);
  const outside = (args: string[]) =>
    stack('rnb-e2e-outside', env)(['-f', e2e('outside.yaml'), ...args]);
  const down = () => {
    // First: it uses the network of the outside project.
    product(['down', '--volumes']);
    outside(['down', '--volumes']);
  };
  try {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=receiver',
        '-addext',
        'subjectAltName=IP:192.31.196.20',
        '-keyout',
        join(certs, 'receiver.key'),
        '-out',
        join(certs, 'receiver.crt'),
      ],
      { stdio: 'ignore' },
    );
    // The containers do not run as the user who made the files.
    chmodSync(certs, 0o755);
    chmodSync(join(certs, 'receiver.key'), 0o644);
    down();
    outside(['up', '--detach', '--wait', '--wait-timeout', '180']);
    expect(product(['config', '--services']).split('\n')).not.toContain(
      'mongo',
    );
    product([
      'up',
      '--detach',
      '--build',
      '--wait',
      '--wait-timeout',
      '180',
      'events',
      'worker',
    ]);
    const delivery = product(
      ['exec', '-T', 'events', 'node', '--input-type=module'],
      DRIVE,
    );
    expect(JSON.parse(delivery)).toEqual({
      test: 202,
      status: 'delivered',
      attempts: 1,
      response: 200,
    });
    const hooks = outside(['logs', 'receiver'])
      .split('\n')
      .filter((line) => line.includes('POST /hook'));
    expect(hooks).toHaveLength(1);
    // Both headers have a value: nginx writes `-` for a missing one.
    expect(hooks[0]).toMatch(/POST \/hook msg_\S+ v1,\S+/);
    expect(
      execFileSync(
        'docker',
        [
          'ps',
          '--all',
          '--quiet',
          '--filter',
          `label=com.docker.compose.project=${PROJECT}`,
          '--filter',
          'label=com.docker.compose.service=mongo',
        ],
        { encoding: 'utf8' },
      ),
    ).toBe('');
  } finally {
    down();
    rmSync(certs, { recursive: true, force: true });
  }
});
