/**
 * Outbound webhook HTTP with SSRF controls (ADR-0035). Code shape from sec-hardening.md 2.2
 * (16/16 attacks refused, DNS rebinding blocked at connect, redirects refused).
 *
 *   assertWebhookUrl(url)  registration AND pre-send: https only, no userinfo, literal IP check after
 *                          `new URL` normalization, resolve A+AAAA and test every address.
 *   ssrfDispatcher()       undici Agent whose connector `lookup` validates the addresses it returns,
 *                          and literal-IP hosts in `connect` (lookup is skipped for them). This pins the
 *                          checked IP: Node connects to exactly what the lookup returned.
 *   send()                 undici fetch with the dispatcher, redirect: 'error', 15 s timeout, no retry.
 */
import type { Agent } from 'undici';

export class SsrfError extends Error {
  constructor(
    readonly code: 'scheme' | 'credentials' | 'blocked_ip' | 'unresolvable',
    detail: string,
  ) {
    super(`${code}: ${detail}`);
  }
}

export interface SsrfOptions {
  /** Test only: `host:port` pairs that skip IP rules and may use http. config.ts refuses it in production. */
  readonly allow?: ReadonlySet<string>;
  /** Test only: let IP rules be tested on http:// URLs. */
  readonly allowHttp?: boolean;
  /** Test only: replaces dns.lookup (the rebinding test's resolver). */
  readonly lookup?: typeof import('node:dns').lookup;
}

/** v4: 0/8 10/8 100.64/10 127/8 169.254/16 172.16/12 192.0.0/24 192.0.2/24 192.168/16 198.18/15 198.51.100/24 203.0.113/24 224/4 240/4; v6 list in sec-hardening 2.2. No ::ffff:0:0/96 rule (it blocks all IPv4). */
export function isBlockedIp(_ip: string): boolean {
  throw new Error('not implemented');
}
export async function assertWebhookUrl(_raw: string, _o?: SsrfOptions): Promise<URL> {
  throw new Error('not implemented');
}
export function ssrfDispatcher(_o?: SsrfOptions): Agent {
  throw new Error('not implemented');
}

/** Standard Webhooks signing with every secret (newest first) -> `webhook-signature: v1,a v1,b`. New timestamp per attempt. */
export function signHeaders(_webhookId: string, _body: string, _secrets: readonly string[], _now: Date): Record<string, string> {
  throw new Error('not implemented');
}

/** `unresolvable` (DNS failure) is retryable: a customer's DNS outage is not an attack. */
export type SendResult =
  | { kind: 'http'; status: number; ms: number }
  | { kind: 'error'; error: 'blocked_ip' | 'timeout' | 'connect' | 'unresolvable' | 'redirect' | 'scheme' | 'credentials'; ms: number };

/** Never throws. Maps SsrfError / undici errors to `error`. Body = JSON.stringify(payload), the exact signed bytes. */
export async function sendWebhook(_url: string, _webhookId: string, _payload: unknown, _secrets: readonly string[], _o?: SsrfOptions & { timeoutMs?: number }): Promise<SendResult> {
  throw new Error('not implemented');
}
