import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Webhook } from 'standardwebhooks';
import { fetch } from 'undici';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertWebhookUrl,
  isBlockedIp,
  sendWebhook,
  ssrfDispatcher,
  type Resolve,
} from './webhook-sender.ts';

/** Answers each address in turn, then repeats the last one. */
const answers = (...ips: string[]): Resolve & { calls: number } => {
  const resolve = Object.assign(
    ((_host, _options, callback) => {
      const address = ips[Math.min(resolve.calls++, ips.length - 1)];
      callback(null, [{ address, family: 4 }]);
    }) as Resolve,
    { calls: 0 },
  );
  return resolve;
};

/** Counts TCP connections, so a connect with no request is also seen. */
const canary = createServer((_request, response) => response.end('secret'));
let connections = 0;
let port = 0;
beforeAll(async () => {
  canary.on('connection', () => connections++);
  await new Promise<void>((done) => canary.listen(0, '127.0.0.1', done));
  port = (canary.address() as AddressInfo).port;
});
afterAll(() => void canary.close());

describe('SSRF', () => {
  it('blocks private ranges and allows public addresses', () => {
    for (const ip of [
      '127.0.0.1',
      '10.0.0.5',
      '100.64.0.1',
      '169.254.169.254',
      '172.31.255.255',
      '192.168.1.1',
      '0.0.0.0',
      '::1',
      '::',
      '::ffff:127.0.0.1',
      '::127.0.0.1',
      '::ffff:0:7f00:1',
      '64:ff9b::7f00:1',
      '2002:7f00:1::',
      'fd00:ec2::254',
      'fe80::1',
      'fec0::1',
      'not-an-ip',
    ])
      expect(isBlockedIp(ip), ip).toBe(true);
    for (const ip of [
      '8.8.8.8',
      '93.184.216.34',
      '172.15.0.1',
      '172.32.0.1',
      '::ffff:8.8.8.8',
      '2606:4700:4700::1111',
    ])
      expect(isBlockedIp(ip), ip).toBe(false);
  });

  it('accepts a public https URL and refuses a name that resolves inside', async () => {
    const url = 'https://hooks.example/in';
    await expect(
      assertWebhookUrl(url, answers('93.184.216.34')),
    ).resolves.toBeInstanceOf(URL);
    await expect(
      assertWebhookUrl(url, answers('10.0.0.5')),
    ).rejects.toMatchObject({ code: 'blocked_ip' });
  });

  it('stops DNS rebinding at connect time', async () => {
    const resolve = answers('93.184.216.34', '127.0.0.1');
    await assertWebhookUrl('https://rebind.example/', resolve); // first answer: public
    const dispatcher = ssrfDispatcher(resolve);
    await expect(
      fetch(`http://rebind.example:${port}/`, { dispatcher }),
    ).rejects.toMatchObject({ cause: { code: 'blocked_ip' } });
    await expect(
      fetch(`http://127.0.0.1:${port}/`, { dispatcher }),
    ).rejects.toMatchObject({ cause: { code: 'blocked_ip' } });
    expect(resolve.calls).toBe(2);
    expect(connections).toBe(0);
    await dispatcher.close();

    // Control: without the guard the same canary is reached.
    const open = await fetch(`http://127.0.0.1:${port}/`);
    expect(await open.text()).toBe('secret');
    expect(connections).toBe(1);
  });
});

describe('sendWebhook', () => {
  it('sends a signed body through the pinned dispatcher, only past the test seam', async () => {
    const seen: { headers: IncomingHttpHeaders; body: string }[] = [];
    const receiver = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => (body += chunk));
      request.on('end', () => {
        seen.push({ headers: request.headers, body });
        if (request.url === '/moved')
          response.writeHead(302, { location: '/' }).end();
        else response.end();
      });
    });
    await new Promise<void>((done) => receiver.listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}/`;
    const allowIps = ['127.0.0.1'];
    const dispatcher = ssrfDispatcher(undefined, allowIps);
    const secret = `whsec_${Buffer.alloc(32, 1).toString('base64')}`;
    const message = {
      url,
      webhookId: 'msg_1',
      body: '{"a":1}',
      secrets: [secret],
      dispatcher,
    };

    expect(await sendWebhook(message)).toMatchObject({ error: 'scheme' });
    expect(seen).toHaveLength(0);
    expect(await sendWebhook({ ...message, allowIps })).toMatchObject({
      statusCode: 200,
      error: null,
    });
    const headers = seen[0].headers as Record<string, string>;
    expect(new Webhook(secret).verify(seen[0].body, headers)).toEqual({ a: 1 });
    expect(
      await sendWebhook({ ...message, url: `${url}moved`, allowIps }),
    ).toMatchObject({ statusCode: null, error: 'redirect' });
    expect(seen).toHaveLength(2);
    await dispatcher.close();
    receiver.close();
  });
});
