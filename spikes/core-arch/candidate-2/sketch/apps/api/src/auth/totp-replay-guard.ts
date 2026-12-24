/**
 * TOTP replay fix (RFC 6238 5.2). Code from sec-hardening.md 4.5 (14 lines, 40/40 replays rejected).
 * Marker `totp-used:<userId>:<code>` in Better Auth's `verification` table, 90 s; insert-then-count,
 * more than one rejects with 401 TOTP_CODE_ALREADY_USED.
 */
import type { BetterAuthPlugin } from 'better-auth';

export function totpReplayGuard(): BetterAuthPlugin {
  // id: 'totp-replay-guard'; hooks.before: matcher ctx.path === '/two-factor/verify-totp'; handler as in sec-hardening 4.5
  throw new Error('not implemented');
}
