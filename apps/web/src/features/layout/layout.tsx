import { useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { webExamples } from '../../examples.ts';
import { authClient } from '../../lib/auth-client.ts';
import { UNREACHABLE } from '../auth/result.ts';

export function Layout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  async function signOut() {
    setError('');
    try {
      const result = await authClient.signOut();
      // Stay: the session is still alive.
      if (result.error) return setError('Sign-out failed. Try again.');
    } catch {
      return setError(UNREACHABLE);
    }
    queryClient.clear();
    await navigate({ to: '/sign-in' });
  }

  return (
    <>
      <header className="flex flex-wrap items-center gap-4 border-b px-4 py-3">
        <nav className="flex flex-1 flex-wrap gap-4 text-sm">
          <Link to="/">Home</Link>
          <Link to="/settings/security">Security</Link>
          <Link to="/settings/webhooks">Webhooks</Link>
          <Link to="/settings/api-keys">API keys</Link>
          {webExamples.nav.map(({ href, label }) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
        <output className="text-sm text-destructive">{error}</output>
        <Button variant="outline" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      </header>
      <main className="mx-auto w-full max-w-2xl px-4 py-8">
        <Outlet />
      </main>
    </>
  );
}
