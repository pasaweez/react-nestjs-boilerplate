// Requests from a container of a stack: each one has its own address.

const SCRIPT = `
import { networkInterfaces } from 'node:os';
const [url, init, list] = process.argv.slice(1).map((arg, i) => (i ? JSON.parse(arg) : arg));
const statuses = [];
for (const headers of list)
  statuses.push((await fetch(url, { ...init, headers: { ...init.headers, ...headers } })).status);
const { address } = Object.values(networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal);
console.log(JSON.stringify({ address, statuses }));
`;

/** One request for each entry of `headers`, one after the other. */
export function sendFrom(
  run: (args: string[]) => string,
  service: string,
  url: string,
  headers: Record<string, string>[],
  init: { method?: string; headers?: object; body?: string } = {},
) {
  const out = run([
    'exec',
    '-T',
    service,
    'node',
    '--input-type=module',
    '-e',
    SCRIPT,
    url,
    JSON.stringify(init),
    JSON.stringify(headers),
  ]);
  return JSON.parse(out) as { address: string; statuses: number[] };
}

export const times = (
  count: number,
  headers: (n: number) => Record<string, string> = () => ({}),
) => Array.from({ length: count }, (_, i) => headers(i + 1));
