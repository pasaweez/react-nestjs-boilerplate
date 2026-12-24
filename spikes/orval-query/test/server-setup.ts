import { spawn, ChildProcess } from 'node:child_process';
let child: ChildProcess;
export async function setup() {
  child = spawn(process.execPath, ['dist/server/main.js'], { env: { ...process.env, PORT: '57100' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise<void>((res, rej) => { child.stdout!.on('data', (d) => String(d).includes('listening') && res()); child.on('exit', rej); setTimeout(() => rej(new Error('server timeout')), 15000); });
}
export async function teardown() { child.kill('SIGTERM'); }
