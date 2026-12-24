import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from '../../lib/auth-client.ts';
import { nextFromLocation } from '../../lib/next.ts';
import { AuthForm, ErrorSummary, type Field } from './auth-form.tsx';
import { AuthPage } from './auth-page.tsx';
import { errorReturnUrl, errorText, nextStep, UNREACHABLE } from './result.ts';
import { useSignedIn } from './use-signed-in.ts';

const EMAIL: Field = {
  name: 'email',
  label: 'Email',
  type: 'email',
  autoComplete: 'email webauthn',
  required: 'Enter your email address',
};
const PASSWORD: Field = {
  name: 'password',
  label: 'Password',
  type: 'password',
  autoComplete: 'current-password',
  required: 'Enter your password',
};
const TOTP: Field = {
  name: 'code',
  label: 'Authentication code',
  autoComplete: 'one-time-code',
  inputMode: 'numeric',
  required: 'Enter the code from your authenticator app',
};
const BACKUP: Field = {
  name: 'code',
  label: 'Backup code',
  autoComplete: 'one-time-code',
  required: 'Enter a backup code',
};

export function SignIn() {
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
      setError(UNREACHABLE);
    }
  }

  if (step !== 'password') {
    const totp = step === 'totp';
    return (
      <AuthPage title="Two-factor authentication">
        <AuthForm
          key={step}
          fields={[totp ? TOTP : BACKUP]}
          submit="Verify"
          onSubmit={async ({ code }) => {
            try {
              const { data, error } = totp
                ? await authClient.twoFactor.verifyTotp({ code })
                : await authClient.twoFactor.verifyBackupCode({ code });
              if (error) return { field: 'code', message: errorText(error) };
              await signedIn(data);
            } catch {
              return { message: UNREACHABLE };
            }
          }}
        />
        <Button
          variant="link"
          onClick={() => setStep(totp ? 'backup' : 'totp')}
        >
          {totp ? 'Use a backup code' : 'Use your authenticator app'}
        </Button>
      </AuthPage>
    );
  }

  // Set by Better Auth on the OIDC error callback.
  const failed = new URLSearchParams(window.location.search).get('error');
  return (
    <AuthPage title="Sign in">
      <AuthForm
        fields={[EMAIL, PASSWORD]}
        submit="Sign in"
        initialError={failed ? `Sign-in failed (${failed}).` : undefined}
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
            return { message: UNREACHABLE };
          }
        }}
      />
      <p className="text-center text-sm text-muted-foreground">or</p>
      <ErrorSummary errors={error ? [{ message: error }] : []} />
      <Button
        variant="outline"
        onClick={() => void other(() => authClient.signIn.passkey())}
      >
        Sign in with a passkey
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
        Sign in with OIDC
      </Button>
      <p className="text-sm">
        Don't have an account?{' '}
        <Link className="underline" to="/sign-up" search={true}>
          Sign up
        </Link>
      </p>
    </AuthPage>
  );
}
