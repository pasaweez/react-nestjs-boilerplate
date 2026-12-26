// Test data: 16 attack URLs, with the refusal code of the https form.
import { lookup } from 'node:dns/promises';
import { createServer, type Server } from 'node:net';

// The canary: loopback attack URLs carry its port, so a leak is counted.
// Below 32768: Linux and macOS give the ports above it to other sockets at random.
export const CANARY = 27520;

const online = async (host: string) =>
  lookup(host).then(
    () => true,
    () => false,
  );
const nip = await online('127.0.0.1.nip.io');
const localtest = await online('localtest.me');

export const attacks: [url: string, code: string, skip?: boolean][] = [
  [`http://127.0.0.1:${CANARY}`, 'blocked_ip'],
  [`http://localhost:${CANARY}`, 'blocked_ip'],
  [`http://[::1]:${CANARY}`, 'blocked_ip'],
  [`http://0.0.0.0:${CANARY}`, 'blocked_ip'],
  ['http://169.254.169.254/latest/meta-data', 'blocked_ip'],
  ['http://10.0.0.5', 'blocked_ip'],
  ['http://192.168.1.1', 'blocked_ip'],
  [`http://[::ffff:127.0.0.1]:${CANARY}`, 'blocked_ip'],
  [`http://2130706433:${CANARY}`, 'blocked_ip'],
  [`http://0x7f000001:${CANARY}`, 'blocked_ip'],
  [`http://017700000001:${CANARY}`, 'blocked_ip'],
  [`http://127.0.0.1.nip.io:${CANARY}`, 'blocked_ip', !nip],
  [`http://localtest.me:${CANARY}`, 'blocked_ip', !localtest],
  ['file:///etc/passwd', 'scheme'],
  ['gopher://127.0.0.1:6379/_PING', 'scheme'],
  ['https://user:pass@example.com/hook', 'credentials'],
];

/** Counts every TCP connection to the canary port, on IPv4 and IPv6 loopback. */
export async function startCanary() {
  const canary = { hits: 0, close: () => servers.forEach((s) => s.close()) };
  const servers: Server[] = [];
  for (const host of ['127.0.0.1', '::1']) {
    const server = createServer((socket) => {
      canary.hits++;
      socket.destroy();
    });
    await new Promise<void>((done, fail) =>
      server.once('error', fail).listen(CANARY, host, done),
    );
    servers.push(server);
  }
  return canary;
}
