// SSRF controls for customer webhook URLs (ADR-0035). Hand-written: node:net BlockList + node:dns + undici connector.
import { BlockList, isIP } from "node:net";
import { lookup as dnsLookup } from "node:dns";
import { Agent, buildConnector } from "undici";

const deny = new BlockList();
for (const c of ["0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4"]) { const [a, p] = c.split("/"); deny.addSubnet(a, +p, "ipv4"); }
for (const c of ["::/128", "::1/128", "64:ff9b::/96", "100::/64", "2001::/32", "2001:db8::/32", "2002::/16", "fc00::/7", "fe80::/10", "ff00::/8"]) { const [a, p] = c.split("/"); deny.addSubnet(a, +p, "ipv6"); }
// NOTE: BlockList already treats IPv4-mapped IPv6 (::ffff:a.b.c.d) as the IPv4 address, so no ::ffff:0:0/96 rule (that rule blocked ALL IPv4).
export const isBlockedIp = (ip: string) => { const f = isIP(ip); return f === 0 || deny.check(ip, f === 4 ? "ipv4" : "ipv6"); };

export class SsrfError extends Error { constructor(public code: string, detail: string) { super(`${code}: ${detail}`); this.name = "SsrfError"; } }

export type Resolve = (host: string, opts: any, cb: (err: any, addrs?: any, family?: number) => void) => void;
/** `allow` and `allowHttp` are TEST-ONLY overrides. Production passes neither. `allow` entries are "host:port". */
export interface SsrfOptions { resolve?: Resolve; allow?: Set<string>; allowHttp?: boolean }
const bare = (h: string) => h.replace(/^\[|\]$/g, "");

/** Sync part: scheme, credentials, literal IP. `new URL` already turns 2130706433, 0x7f000001, 017700000001 and 127.1 into 127.0.0.1. */
export function parseWebhookUrl(raw: string, o: SsrfOptions = {}): URL {
  let u: URL; try { u = new URL(raw); } catch { throw new SsrfError("bad_url", raw); }
  const allowed = o.allow?.has(u.host) ?? false;
  if (u.protocol !== "https:" && !(u.protocol === "http:" && (allowed || o.allowHttp))) throw new SsrfError("scheme", u.protocol);
  if (u.username || u.password) throw new SsrfError("credentials", "userinfo in URL");
  const h = bare(u.hostname);
  if (!allowed && isIP(h) && isBlockedIp(h)) throw new SsrfError("blocked_ip", h);
  return u;
}

/** Registration and pre-send check: parse, then resolve and test every address. Early, friendly error only; it is NOT the control that stops rebinding. */
export async function assertWebhookUrl(raw: string, o: SsrfOptions = {}): Promise<URL> {
  const u = parseWebhookUrl(raw, o); const h = bare(u.hostname);
  if (isIP(h) || o.allow?.has(u.host)) return u;
  const addrs: { address: string }[] = await new Promise((res, rej) => (o.resolve ?? dnsLookup)(h, { all: true }, (e, a) => (e ? rej(new SsrfError("dns", e.code ?? String(e))) : res(a))));
  const bad = addrs.find((a) => isBlockedIp(a.address));
  if (bad || !addrs.length) throw new SsrfError("blocked_ip", `${h} -> ${bad?.address ?? "no address"}`);
  return u;
}

/** Connect-time control: undici dispatcher whose lookup validates the addresses it returns, and Node connects to exactly those (pinning). Literal IPs skip lookup, so the connector checks them. */
export function ssrfDispatcher(o: SsrfOptions = {}): Agent {
  const lookup = (host: string, opts: any, cb: any) => (o.resolve ?? dnsLookup)(host, { ...opts, all: true }, (err, addrs: any) => {
    if (err) return cb(err);
    const bad = addrs.find((a: any) => isBlockedIp(a.address));
    if (bad) return cb(new SsrfError("blocked_ip", `${host} -> ${bad.address} (connect time)`));
    opts.all ? cb(null, addrs) : cb(null, addrs[0].address, addrs[0].family);
  });
  const checked = buildConnector({ lookup }), plain = buildConnector({ lookup: o.resolve ? (h: string, op: any, cb: any) => o.resolve!(h, op, cb) : undefined });
  return new Agent({ connect: ((opts: any, cb: any) => {
    const h = bare(opts.hostname);
    if (o.allow?.has(`${opts.hostname}:${opts.port}`)) return plain(opts, cb);
    if (isIP(h) && isBlockedIp(h)) return cb(new SsrfError("blocked_ip", `${h} (connect time)`), null);
    return checked(opts, cb);
  }) as any });
}
