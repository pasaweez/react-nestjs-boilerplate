import type { BetterAuthPlugin } from 'better-auth';
import { createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';

/**
 * RFC 6238 5.2: a TOTP code works once. Better Auth 1.7.31 accepts a replay (ADR-0039,
 * sec-hardening.md 4.5). Inserts a (user, code) marker in the `verification` table, then counts:
 * more than one is a replay or a race, and both are rejected.
 */
export const totpReplayGuard = () =>
  ({
    id: 'totp-replay-guard',
    hooks: {
      before: [
        {
          matcher: (ctx) => ctx.path === '/two-factor/verify-totp',
          handler: createAuthMiddleware(async (ctx) => {
            const { code } = (ctx.body ?? {}) as { code?: unknown };
            if (typeof code !== 'string') return;
            // With a session (enrolment) or with the pending 2FA cookie (sign-in).
            const pending = await ctx.getSignedCookie(
              ctx.context.createAuthCookie('two_factor').name,
              ctx.context.secret,
            );
            const userId =
              (await getSessionFromCtx(ctx))?.user.id ??
              (pending
                ? (
                    await ctx.context.internalAdapter.findVerificationValue(
                      pending,
                    )
                  )?.value
                : undefined);
            if (!userId) return; // the endpoint returns its own error
            const identifier = `totp-used:${userId}:${code}`;
            await ctx.context.internalAdapter.createVerificationValue({
              identifier,
              value: '1',
              expiresAt: new Date(Date.now() + 90_000), // 3 periods
            });
            const markers = await ctx.context.adapter.findMany({
              model: 'verification',
              where: [{ field: 'identifier', value: identifier }],
            });
            if (markers.length > 1) {
              throw ctx.error('UNAUTHORIZED', {
                message: 'TOTP code already used',
                code: 'TOTP_CODE_ALREADY_USED',
              });
            }
          }),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;
