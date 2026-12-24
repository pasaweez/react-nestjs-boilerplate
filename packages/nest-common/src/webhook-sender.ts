// SSRF controls for customer webhook URLs (ADR-0035). From spikes/sec-hardening, without its
// test-only overrides. No parameter properties: Node runs this file with type stripping.
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Webhook } from 'standardwebhooks';
import { Agent, buildConnector, fetch, type Dispatcher } from 'undici';

const deny = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  deny.addSubnet(address, prefix, 'ipv4');
// BlockList already treats IPv4-mapped IPv6 (::ffff:a.b.c.d) as the IPv4 address. Do not add
// ::ffff:0:0/96: it blocks all of IPv4.
for (const [address, prefix] of [
  ['::', 96], // unspecified, loopback, IPv4-compatible
  ['::ffff:0:0:0', 96], // SIIT IPv4-translated
  ['64:ff9b::', 96], // NAT64
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001::', 32], // Teredo
  ['2001:db8::', 32],
  ['2002::', 16], // 6to4
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8],
] as const)
  deny.addSubnet(address, prefix, 'ipv6');

export function isBlockedIp(ip: string): boolean {
  const family = isIP(ip);
  return family === 0 || deny.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

export type SsrfCode =
  'bad_url' | 'scheme' | 'credentials' | 'blocked_ip' | 'dns';

export class SsrfError extends Error {
  readonly code: SsrfCode;
  constructor(code: SsrfCode, detail: string) {
    super(`${code}: ${detail}`);
    this.name = 'SsrfError';
    this.code = code;
  }
}

/** `dns.lookup` with `all: true`. Replaceable so a test can fake rebinding. */
export type Resolve = (
  host: string,
  options: { all: true },
  callback: (
    error: NodeJS.ErrnoException | null,
    addresses: LookupAddress[],
  ) => void,
) => void;

const bare = (host: string) => host.replace(/^\[|\]$/g, '');

/**
 * `allowIps` is a test seam: exact addresses that pass the block list, so a test can use a local
 * receiver. Production code never sets it, and no env or config key reaches it.
 */
const refused = (ip: string, allowIps: readonly string[]) =>
  isBlockedIp(ip) && !allowIps.includes(ip);

const DNS_TIMEOUT_MS = 10_000;

/** All addresses of a host, or an error when any one of them is blocked. */
function resolveChecked(
  resolve: Resolve,
  host: string,
  options: object,
  allowIps: readonly string[],
  done: (error: Error | null, addresses: LookupAddress[]) => void,
) {
  // A hung lookup must end well inside the 60 s delivery lease, or another relay sends again.
  let finished = false;
  const timer = setTimeout(() => {
    finished = true;
    done(new SsrfError('dns', `${host} timeout`), []);
  }, DNS_TIMEOUT_MS);
  resolve(host, { ...options, all: true }, (error, addresses) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (error) return done(new SsrfError('dns', error.code ?? host), []);
    const bad = addresses.find((a) => refused(a.address, allowIps));
    if (bad || !addresses.length) {
      const detail = `${host} -> ${bad?.address ?? 'no address'}`;
      return done(new SsrfError('blocked_ip', detail), []);
    }
    done(null, addresses);
  });
}

/**
 * Registration and pre-send check: https only, no userinfo, no blocked address. An early error
 * only. It does NOT stop DNS rebinding; `ssrfDispatcher` does.
 */
export async function assertWebhookUrl(
  raw: string,
  resolve: Resolve = dnsLookup,
  allowIps: readonly string[] = [],
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SsrfError('bad_url', 'not a URL');
  }
  // `new URL` already turns 2130706433, 0x7f000001, 017700000001 and 127.1 into 127.0.0.1.
  const host = bare(url.hostname);
  const testHttp = url.protocol === 'http:' && allowIps.includes(host);
  if (url.protocol !== 'https:' && !testHttp)
    throw new SsrfError('scheme', url.protocol);
  if (url.username || url.password)
    throw new SsrfError('credentials', 'userinfo in URL');
  if (isIP(host)) {
    if (refused(host, allowIps)) throw new SsrfError('blocked_ip', host);
    return url;
  }
  await new Promise<void>((done, fail) =>
    resolveChecked(resolve, host, {}, allowIps, (error) =>
      error ? fail(error) : done(),
    ),
  );
  return url;
}

/**
 * Connect-time control: the lookup that undici's connector uses checks what it returns, and Node
 * connects to exactly those addresses (pinning). Use it with undici's own `fetch` and
 * `redirect: 'error'`.
 */
export function ssrfDispatcher(
  resolve: Resolve = dnsLookup,
  allowIps: readonly string[] = [],
): Agent {
  const lookup: LookupFunction = (host, options, callback) =>
    resolveChecked(resolve, host, options, allowIps, (error, addresses) => {
      if (error) return callback(error, '');
      if (options.all) return callback(null, addresses);
      callback(null, addresses[0].address, addresses[0].family);
    });
  const connect = buildConnector({ lookup });
  return new Agent({
    connect: (options, callback) => {
      // A literal IP never reaches `lookup`, so it is checked here.
      const host = bare(options.hostname);
      if (isIP(host) && refused(host, allowIps))
        return callback(new SsrfError('blocked_ip', host), null);
      connect(options, callback);
    },
  });
}

export const SEND_TIMEOUT_MS = 15_000;

export interface SendResult {
  /** Null when no response arrived. */
  statusCode: number | null;
  /** A short code only: a message can hold an internal address. */
  error: string | null;
  ms: number;
}

function errorCode(error: unknown): string {
  const { name, code, cause } = error as {
    name?: string;
    code?: string;
    cause?: { code?: string; message?: string };
  };
  if (error instanceof SsrfError) return error.code;
  if (name === 'TimeoutError') return 'timeout';
  if (cause?.message === 'unexpected redirect') return 'redirect';
  return cause?.code ?? code ?? 'error';
}

/** One signed POST (Standard Webhooks). Never throws. */
export async function sendWebhook({
  url,
  webhookId,
  body,
  secrets,
  dispatcher,
  resolve = dnsLookup,
  allowIps = [],
  timeoutMs = SEND_TIMEOUT_MS,
}: {
  url: string;
  webhookId: string;
  body: string;
  /** Newest first. Each one signs, so a rotated secret keeps working. */
  secrets: readonly string[];
  /** From `ssrfDispatcher`, with the same `resolve` and `allowIps`. */
  dispatcher: Dispatcher;
  resolve?: Resolve;
  allowIps?: readonly string[];
  timeoutMs?: number;
}): Promise<SendResult> {
  const started = Date.now();
  const done = (statusCode: number | null, error: string | null) => ({
    statusCode,
    error,
    ms: Date.now() - started,
  });
  try {
    await assertWebhookUrl(url, resolve, allowIps);
    const now = new Date();
    const signature = secrets
      .map((secret) => new Webhook(secret).sign(webhookId, now, body))
      .join(' ');
    const response = await fetch(url, {
      method: 'POST',
      body,
      headers: {
        'content-type': 'application/json',
        'webhook-id': webhookId,
        'webhook-timestamp': `${Math.floor(now.getTime() / 1000)}`,
        'webhook-signature': signature,
      },
      dispatcher,
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    // The body is never read. Cancel it so the connection is freed.
    await response.body?.cancel().catch(() => {});
    return done(response.status, null);
  } catch (error) {
    return done(null, errorCode(error));
  }
}
