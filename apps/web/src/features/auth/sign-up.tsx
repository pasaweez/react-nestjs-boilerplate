import { Link } from '@tanstack/react-router';
import { authClient } from '../../lib/auth-client.ts';
import { AuthForm, type Field } from './auth-form.tsx';
import { AuthPage } from './auth-page.tsx';
import { errorText, UNREACHABLE } from './result.ts';
import { useSignedIn } from './use-signed-in.ts';

const FIELDS: Field[] = [
  {
    name: 'name',
    label: 'Name',
    autoComplete: 'name',
    required: 'Enter your name',
  },
  {
    name: 'email',
    label: 'Email',
    type: 'email',
    autoComplete: 'email',
    required: 'Enter your email address',
  },
  {
    name: 'password',
    label: 'Password',
    type: 'password',
    autoComplete: 'new-password',
    // Better Auth's default minimum. The server checks it too.
    minLength: 8,
    required: 'Enter a password',
  },
];

export function SignUp() {
  const signedIn = useSignedIn();
  return (
    <AuthPage title="Sign up">
      <AuthForm
        fields={FIELDS}
        submit="Sign up"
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
            return { message: UNREACHABLE };
          }
        }}
      />
      <p className="text-sm">
        Already have an account?{' '}
        <Link className="underline" to="/sign-in" search={true}>
          Sign in
        </Link>
      </p>
    </AuthPage>
  );
}
