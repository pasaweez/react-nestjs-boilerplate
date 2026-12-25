import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from '../../lib/auth-client.ts';
import { nextFromLocation } from '../../lib/next.ts';
import { AuthForm, ErrorSummary, type Field } from './auth-form.tsx';
import { AuthPage } from './auth-page.tsx';
import { errorReturnUrl, errorText, nextStep, unreachable } from './result.ts';
import { useSignedIn } from './use-signed-in.ts';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';

const EMAIL: Field = {
  name: 'email',
  label: msg`Email`,
  type: 'email',
  autoComplete: 'email webauthn',
  required: msg`Enter your email address`,
};
const PASSWORD: Field = {
  name: 'password',
  label: msg`Password`,
  type: 'password',
  autoComplete: 'current-password',
  required: msg`Enter your password`,
};
const TOTP: Field = {
  name: 'code',
  label: msg`Authentication code`,
  autoComplete: 'one-time-code',
  inputMode: 'numeric',
  required: msg`Enter the code from your authenticator app`,
};
const BACKUP: Field = {
  name: 'code',
  label: msg`Backup code`,
  autoComplete: 'one-time-code',
  required: msg`Enter a backup code`,
};

export function SignIn() {
  const { t } = useLingui();
  const signedIn = useSignedIn();
  const [step, setStep] = useState<'password' | 'totp' | 'backup'>('password');
  const [error, setError] = useState<string>();

  async function other(
    action: () => Promise<{ data: unknown; error: object | null }>,
  ) {
    setError(undefined);
    try {
      const result = await action();
      if (result.error) setError(errorText(result.error));
      else await signedIn(result.data);
    } catch {
      setError(unreachable());
    }
  }

  if (step !== 'password') {
    const totp = step === 'totp';
    return (
      <AuthPage title={t`Two-factor authentication`}>
        <AuthForm
          key={step}
          fields={[totp ? TOTP : BACKUP]}
          submit={t`Verify`}
          onSubmit={async ({ code }) => {
            try {
              const { data, error } = totp
                ? await authClient.twoFactor.verifyTotp({ code })
                : await authClient.twoFactor.verifyBackupCode({ code });
              if (error) return { field: 'code', message: errorText(error) };
              await signedIn(data);
            } catch {
              return { message: unreachable() };
            }
          }}
        />
        <Button
          variant="link"
          onClick={() => setStep(totp ? 'backup' : 'totp')}
        >
          {totp ? (
            <Trans>Use a backup code</Trans>
          ) : (
            <Trans>Use your authenticator app</Trans>
          )}
        </Button>
      </AuthPage>
    );
  }

  // Set by Better Auth on the OIDC error callback.
  const failed = new URLSearchParams(window.location.search).get('error');
  return (
    <AuthPage title={t`Sign in`}>
      <AuthForm
        fields={[EMAIL, PASSWORD]}
        submit={t`Sign in`}
        initialError={failed ? t`Sign-in failed (${failed}).` : undefined}
        onSubmit={async ({ email, password }) => {
          setError(undefined);
          try {
            const { data, error } = await authClient.signIn.email({
              email,
              password,
            });
            if (error) return { field: 'email', message: errorText(error) };
            if (nextStep(data) === 'two-factor') setStep('totp');
            else await signedIn(data);
          } catch {
            return { message: unreachable() };
          }
        }}
      />
      <p className="text-center text-sm text-muted-foreground">
        <Trans>or</Trans>
      </p>
      <ErrorSummary errors={error ? [{ message: error }] : []} />
      <Button
        variant="outline"
        onClick={() => void other(() => authClient.signIn.passkey())}
      >
        <Trans>Sign in with a passkey</Trans>
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          void other(() =>
            authClient.signIn.social({
              provider: 'oidc',
              callbackURL: nextFromLocation() ?? `${window.location.origin}/`,
              errorCallbackURL: errorReturnUrl(window.location.href),
            }),
          )
        }
      >
        <Trans>Sign in with OIDC</Trans>
      </Button>
      <p className="text-sm">
        <Trans>
          Don't have an account?{' '}
          <Link className="underline" to="/sign-up" search={true}>
            Sign up
          </Link>
        </Trans>
      </p>
    </AuthPage>
  );
}
