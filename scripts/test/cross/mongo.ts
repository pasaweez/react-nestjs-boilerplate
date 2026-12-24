// Test helper: one MongoDB replica set (and Redis) in Docker for the whole run.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { startRedis } from './redis.ts';

// The same port inside and outside, so the replica set member address works from the host.
const PORT = 57117;
export const MONGO_URL = `mongodb://127.0.0.1:${PORT}/events?replicaSet=rs0&directConnection=true`;

const docker = (...args: string[]) =>
  execFileSync('docker', args, { stdio: 'pipe' }).toString().trim();
const mongosh = (id: string, script: string) =>
  docker(
    'exec',
    id,
    'mongosh',
    '--port',
    `${PORT}`,
    '--quiet',
    '--eval',
    script,
  );

async function until(check: () => boolean) {
  for (let i = 0; ; i++) {
    try {
      if (check()) return;
    } catch (error) {
      if (i >= 60) throw error;
    }
    if (i >= 60) throw new Error('MongoDB did not become ready');
    await new Promise((done) => setTimeout(done, 500));
  }
}

export default async function setup() {
  try {
    docker('info');
  } catch {
    throw new Error(
      'These tests need Docker for MongoDB, and `docker info` failed. Install or start Docker.',
    );
  }
  try {
    docker('rm', '-f', 'repo-test-mongo'); // left by a killed run
  } catch {
    // none
  }
  const id = docker(
    'run',
    '-d',
    '--rm',
    '--name',
    'repo-test-mongo',
    '-p',
    `127.0.0.1:${PORT}:${PORT}`,
    'mongo:8',
    '--replSet',
    'rs0',
    '--port',
    `${PORT}`,
    '--bind_ip_all',
  );
  const stop = () => void docker('rm', '-f', id);
  try {
    await until(() => mongosh(id, 'db.runCommand({ping:1}).ok') === '1');
    mongosh(
      id,
      `rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:${PORT}'}]})`,
    );
    await until(() => mongosh(id, 'db.hello().isWritablePrimary') === 'true');
    execFileSync('pnpm', ['exec', 'prisma', 'db', 'push', '--skip-generate'], {
      cwd: join(import.meta.dirname, '../../../apps/events'),
      env: { ...process.env, EVENTS_DATABASE_URL: MONGO_URL },
      stdio: 'pipe',
    });
    const stopRedis = await startRedis();
    return () => {
      stopRedis();
      stop();
    };
  } catch (error) {
    stop();
    throw error;
  }
}
