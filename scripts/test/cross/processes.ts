// Test helper: child Node processes that print READY, then RESULT <json> after a line on stdin.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export function startProcess(file: string, env: Record<string, string>) {
  const child = spawn(process.execPath, [join(import.meta.dirname, file)], {
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const lines = createInterface({ input: child.stdout });
  const line = (prefix: string) =>
    new Promise<string>((done, fail) => {
      lines.on('line', (text) => {
        if (text.startsWith(prefix)) done(text.slice(prefix.length).trim());
      });
      child.once('exit', (code) => fail(new Error(`${file} exited ${code}`)));
    });
  const ready = line('READY');
  return {
    ready,
    async result<T>(): Promise<T> {
      const result = line('RESULT');
      child.stdin.write('go\n');
      return JSON.parse(await result) as T;
    },
    kill: () => void child.kill('SIGKILL'),
  };
}
