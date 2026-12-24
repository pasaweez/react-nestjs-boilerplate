// apps/events/src/ssrf/ssrf.ts  -- port of the spike code (sec-hardening.md 2.2), ADR-0035
import type { Agent } from 'undici';

export type SsrfCode = 'scheme' | 'credentials' | 'blocked_ip';
export declare class SsrfError extends Error {
  code: SsrfCode;
}
export interface SsrfOptions {
  /** tests only; config.ts refuses it when NODE_ENV=production */
  allow?: ReadonlySet<string>; // host:port
  resolve?: (host: string) => Promise<string[]>; // rebinding test
}
export function isBlockedIp(ip: string): boolean {
  throw new Error('not implemented'); // BlockList; do NOT add ::ffff:0:0/96 (blocks all IPv4)
}
/** registration and pre-send: scheme, credentials, literal IP, every A/AAAA record */
export function assertWebhookUrl(raw: string, o?: SsrfOptions): Promise<URL> {
  throw new Error('not implemented');
}
/** connect-time pinning: the connector's lookup validates what it returns */
export function ssrfDispatcher(o?: SsrfOptions): Agent {
  throw new Error('not implemented');
}
