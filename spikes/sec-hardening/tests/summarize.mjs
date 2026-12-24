// Builds results/sec-hardening.json (pass/fail per item) from the raw result files. Run after a-ssrf, b-throttler, c-auth.
import { readFileSync, writeFileSync } from "node:fs";
const rd = (f) => JSON.parse(readFileSync(new URL(`../results/${f}`, import.meta.url), "utf8"));
const A = rd("a-ssrf.json").rows, B = rd("b-throttler.json"), C = rd("c-auth.json");
const attacks = A.filter((r) => r.tested_url);
const blockedAll = (k) => attacks.filter((r) => r[k] !== null).every((r) => r[k].blocked);
const reb = A.find((r) => r.case === "dns rebinding"), red = A.find((r) => r.case.startsWith("302")), pos = A.find((r) => r.case.startsWith("allowed"));
const b = Object.fromEntries(B.map((r) => [r.label, r]));
const redis = b["redis storage, 2 instances, alternating"], mem = b["in-memory storage, 2 instances, alternating"];
const sum = {
  date: "2026-12-20", node: process.version,
  A_ssrf: {
    pass: blockedAll("register_prod_http") && blockedAll("register_ip_rules") && blockedAll("send_precheck_and_dispatcher") && blockedAll("send_dispatcher_only") && attacks.every((r) => r.canary_hits === 0) && reb.naive_canary_hits === 1 && reb.connect_canary_hits === 0 && reb.full_canary_hits === 0 && reb.prod_canary_hits === 0 && reb.prod_calls.length === 3 && reb.prod_send_public_then_private.by === "connect:blocked_ip" && red.canary_hits_a === 0 && red.canary_hits_b === 0 && red.canary_hits_control === 1 && pos.local_receiver.status === 200 && pos.public_https_example_com.status > 0,
    attack_cases: attacks.length, blocked_at_registration: attacks.filter((r) => r.register_ip_rules.blocked && r.register_prod_http.blocked).length, blocked_at_send: attacks.filter((r) => r.send_precheck_and_dispatcher.blocked).length,
    blocked_by_dispatcher_alone: attacks.filter((r) => r.send_dispatcher_only?.blocked).length, dispatcher_alone_applicable: attacks.filter((r) => r.send_dispatcher_only !== null).length, canary_hits_total: attacks.reduce((s, r) => s + r.canary_hits, 0),
    rebinding: { naive_pre_resolve_only_canary_hits: reb.naive_canary_hits, connect_time_canary_hits: reb.connect_canary_hits, dispatcher_only_after_registration_canary_hits: reb.full_canary_hits, production_send_public_public_private: { calls: reb.prod_calls, result: reb.prod_send_public_then_private, canary_hits: reb.prod_canary_hits } },
    redirect: { production_canary_hits: red.canary_hits_a, follow_plus_dispatcher_canary_hits: red.canary_hits_b, unprotected_control_canary_hits: red.canary_hits_control },
    positive: pos,
  },
  B_throttler: {
    pass: redis.ok200 === 10 && redis.blocked429 === 20 && redis.retryAfterOn429.length === 1 && mem.ok200 === 20 && mem.blocked429 === 10 && b["trustProxy=false + spoofed XFF (different per request), redis"].ok200 === 10,
    redis: { "200": redis.ok200, "429": redis.blocked429, retryAfter: redis.retryAfterOn429 }, memory: { "200": mem.ok200, "429": mem.blocked429 },
    trust_proxy: B.filter((r) => r.label.startsWith("trustProxy")).map((r) => ({ label: r.label, "200": r.ok200, "429": r.blocked429, ips_seen: r.ips.slice(0, 3) })),
  },
  C_better_auth: {
    cookie_cache_off: { pass: C.cache["cookieCache off (ADR-0039 setting)"].replaySignedOutCookie_0s === 401 && C.cache["cookieCache off (ADR-0039 setting)"].replaySignedOutCookie_5s === 401, off: C.cache["cookieCache off (ADR-0039 setting)"], on_control: C.cache["cookieCache on (control, maxAge 300)"] },
    refresh_reuse_0: { pass: C.reuse["refreshTokenReuseInterval: 0"].secondImmediateReuse === 400, default: C.reuse["mcp() default (no option)"], zero: C.reuse["refreshTokenReuseInterval: 0"] },
    access_token_60s: { pass: C.ttl["accessTokenExpiresIn: 60"].mcp_at_30s === 200 && C.ttl["accessTokenExpiresIn: 60"].mcp_after_exp_plus_1_5s === 401, result: C.ttl["accessTokenExpiresIn: 60"], default: C.ttl.default },
    dcr_off: { pass: C.dcr["DCR off (allowDynamicClientRegistration: false)"].anonymous.status === 403 && C.dcr["DCR off (allowDynamicClientRegistration: false)"].withSession.status === 403, result: C.dcr },
    totp_replay: { library_accepts_replay: C.totp["trials: library default"].sequential_first_second["200/200"] === 20, fix_pass: C.totp["trials: with totp-replay-guard hook"].sequential_first_second["200/401"] === 20 && C.totp["trials: with totp-replay-guard hook"].parallel_pair_statuses["200/401"] === 20, result: C.totp },
  },
};
writeFileSync(new URL("../results/sec-hardening.json", import.meta.url), JSON.stringify(sum, null, 1));
console.log(JSON.stringify({ A: sum.A_ssrf.pass, B: sum.B_throttler.pass, C: Object.fromEntries(Object.entries(sum.C_better_auth).map(([k, v]) => [k, v.pass ?? v.fix_pass])) }));
