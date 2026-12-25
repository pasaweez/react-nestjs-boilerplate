import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { renderSVG } from 'uqr';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '../../components/badge.tsx';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { SecretOnce } from '../../components/secret-once.tsx';
import { authClient } from '../../lib/auth-client.ts';
import { AuthForm, type Field } from '../auth/auth-form.tsx';
import { authResult } from '../auth/result.ts';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';

const PASSWORD: Field = {
  name: 'password',
  label: msg`Password`,
  type: 'password',
  autoComplete: 'current-password',
  required: msg`Enter your password`,
};
const CODE: Field = {
  name: 'code',
  label: msg`Code from your authenticator app`,
  autoComplete: 'one-time-code',
  inputMode: 'numeric',
  required: msg`Enter the code from your authenticator app`,
};

type Setup = { totpURI: string; backupCodes: string[]; confirmed: boolean };

async function loadState() {
  const [session, accounts] = await Promise.all([
    authResult(authClient.getSession()),
    authResult(authClient.listAccounts()),
  ]);
  return {
    on: Boolean(
      (session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled,
    ),
    // Better Auth asks for the password, which an OIDC-only user does not have.
    hasPassword: accounts.some((a) => a.providerId === 'credential'),
  };
}

function Scan({
  setup,
  onCancel,
  onConfirmed,
}: {
  setup: Setup;
  onCancel: () => void;
  onConfirmed: () => Promise<void>;
}) {
  const { t } = useLingui();
  // Drawn here: the URI holds the secret, so it goes to no other service.
  const qr = encodeURIComponent(renderSVG(setup.totpURI));
  return (
    <div className="grid justify-items-start gap-3">
      <p className="text-sm">
        <Trans>
          Scan the QR code with your authenticator app, or type the setup key.
        </Trans>
      </p>
      <img
        className="size-48"
        src={`data:image/svg+xml,${qr}`}
        alt={t`QR code for your authenticator app`}
      />
      <p className="text-sm break-all">
        <Trans>Setup key:</Trans>{' '}
        <code data-testid="setup-key">
          {new URL(setup.totpURI).searchParams.get('secret')}
        </code>
      </p>
      <AuthForm
        fields={[CODE]}
        submit={t`Confirm code`}
        onSubmit={async ({ code }) => {
          try {
            await authResult(authClient.twoFactor.verifyTotp({ code }));
          } catch (error) {
            return { field: 'code', message: (error as Error).message };
          }
          await onConfirmed();
        }}
      />
      <Button variant="link" onClick={onCancel}>
        <Trans>Cancel setup</Trans>
      </Button>
    </div>
  );
}

export function TwoFactor() {
  const { t } = useLingui();
  const state = useQuery({ queryKey: ['two-factor'], queryFn: loadState });
  const [setup, setSetup] = useState<Setup>();

  function body() {
    if (!state.data) return <QueryState query={state} empty="" />;
    if (setup?.confirmed)
      return (
        <SecretOnce
          title={t`Backup codes`}
          value={setup.backupCodes.join('\n')}
          filename="backup-codes.txt"
          onDone={() => setSetup(undefined)}
        />
      );
    if (setup)
      return (
        <Scan
          setup={setup}
          onCancel={() => setSetup(undefined)}
          onConfirmed={async () => {
            setSetup({ ...setup, confirmed: true });
            await state.refetch();
          }}
        />
      );
    if (!state.data.hasPassword)
      return (
        <p className="text-sm">
          <Trans>
            An authenticator app code applies to password sign-in only. Your
            account has no password.
          </Trans>
        </p>
      );
    if (state.data.on)
      return (
        <div>
          <ConfirmButton
            label={t`Turn off`}
            message={t`Turn off two-factor authentication? Password sign-in will need no code.`}
            onConfirm={async (data) => {
              const password = data.get('password') as string;
              if (!password) throw new Error(t`Enter your password`);
              await authResult(authClient.twoFactor.disable({ password }));
              await state.refetch();
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor="disable-password">
                <Trans>Password</Trans>
              </Label>
              <Input
                id="disable-password"
                name="password"
                type="password"
                autoComplete="current-password"
              />
            </div>
          </ConfirmButton>
        </div>
      );
    return (
      <AuthForm
        fields={[PASSWORD]}
        submit={t`Set up two-factor authentication`}
        onSubmit={async ({ password }) => {
          try {
            const data = await authResult(
              authClient.twoFactor.enable({ password }),
            );
            const { totpURI, backupCodes } = data as Omit<Setup, 'confirmed'>;
            setSetup({ totpURI, backupCodes, confirmed: false });
          } catch (error) {
            return { field: 'password', message: (error as Error).message };
          }
        }}
      />
    );
  }

  return (
    <section className="grid gap-3">
      <h2 className="flex items-center gap-2 font-semibold">
        <Trans>Two-factor authentication</Trans>
        {state.data && <Badge>{state.data.on ? t`On` : t`Off`}</Badge>}
      </h2>
      {body()}
    </section>
  );
}
