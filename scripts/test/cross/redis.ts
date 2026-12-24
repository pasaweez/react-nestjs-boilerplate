// Test helper: one Redis in Docker for the whole run.
import { execFileSync } from 'node:child_process';

const PORT = 57379;
export const REDIS_URL = `redis://127.0.0.1:${PORT}`;
const NAME = 'repo-test-redis';

const docker = (...args: string[]) =>
  execFileSync('docker', args, { stdio: 'pipe' }).toString().trim();

export async function startRedis() {
  docker('rm', '-f', NAME); // left by a killed run; -f succeeds when there is none
  docker(
    'run',
    '-d',
    '--rm',
    '--name',
    NAME,
    '-p',
    `127.0.0.1:${PORT}:6379`,
    'redis:8',
  );
  for (let i = 0; ; i++) {
    try {
      if (docker('exec', NAME, 'redis-cli', 'ping') === 'PONG') break;
    } catch (error) {
      if (i >= 60) throw error;
    }
    if (i >= 60) throw new Error('Redis did not become ready');
    await new Promise((done) => setTimeout(done, 500));
  }
  return () => void docker('rm', '-f', NAME);
}
