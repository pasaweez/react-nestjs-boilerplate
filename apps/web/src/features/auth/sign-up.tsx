import { Link } from '@tanstack/react-router';
import { authClient } from '../../lib/auth-client.ts';
import { AuthForm, type Field } from './auth-form.tsx';
import { AuthPage } from './auth-page.tsx';
import { errorText, unreachable } from './result.ts';
import { useSignedIn } from './use-signed-in.ts';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';

const FIELDS: Field[] = [
  {
    name: 'name',
    label: msg`Name`,
    autoComplete: 'name',
    required: msg`Enter your name`,
  },
  {
    name: 'email',
    label: msg`Email`,
    type: 'email',
    autoComplete: 'email',
    required: msg`Enter your email address`,
  },
  {
    name: 'password',
    label: msg`Password`,
    type: 'password',
    autoComplete: 'new-password',
    // Better Auth's default minimum. The server checks it too.
    minLength: 8,
    required: msg`Enter a password`,
  },
];

export function SignUp() {
  const { t } = useLingui();
  const signedIn = useSignedIn();
  return (
    <AuthPage title={t`Sign up`}>
      <AuthForm
        fields={FIELDS}
        submit={t`Sign up`}
        onSubmit={async ({ name, email, password }) => {
          try {
            const { data, error } = await authClient.signUp.email({
              name,
              email,
              password,
            });
            if (error) {
              const field = error.code?.startsWith('PASSWORD')
                ? 'password'
                : 'email';
              return { field, message: errorText(error) };
            }
            await signedIn(data);
          } catch {
            return { message: unreachable() };
          }
        }}
      />
      <p className="text-sm">
        <Trans>
          Already have an account?{' '}
          <Link className="underline" to="/sign-in" search={true}>
            Sign in
          </Link>
        </Trans>
      </p>
    </AuthPage>
  );
}
