import { useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { LanguageSwitcher } from '../../components/language-switcher.tsx';
import { APP_PATH } from '../../config.ts';
import { webExamples } from '../../examples.ts';
import { authClient } from '../../lib/auth-client.ts';
import { unreachable } from '../auth/result.ts';
import { Trans, useLingui } from '@lingui/react/macro';

export function Layout() {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  async function signOut() {
    setError('');
    try {
      const result = await authClient.signOut();
      // Stay: the session is still alive.
      if (result.error) return setError(t`Sign-out failed. Try again.`);
    } catch {
      return setError(unreachable());
    }
    queryClient.clear();
    await navigate({ to: '/sign-in' });
  }

  return (
    <>
      <header className="flex flex-wrap items-center gap-4 border-b px-4 py-3">
        <nav className="flex flex-1 basis-full flex-wrap gap-4 text-sm sm:basis-0">
          <Link to="/">
            <Trans>Home</Trans>
          </Link>
          <Link to="/settings/security">
            <Trans>Security</Trans>
          </Link>
          <Link to="/settings/webhooks">
            <Trans>Webhooks</Trans>
          </Link>
          <Link to="/settings/api-keys">
            <Trans>API keys</Trans>
          </Link>
          {webExamples.nav.map(({ href, label }) => (
            <a key={href} href={APP_PATH + href}>
              {t(label)}
            </a>
          ))}
        </nav>
        <LanguageSwitcher />
        <output className="text-sm text-destructive">{error}</output>
        <Button variant="outline" size="sm" onClick={() => void signOut()}>
          <Trans>Sign out</Trans>
        </Button>
      </header>
      <main className="mx-auto w-full max-w-2xl px-4 py-8">
        <Outlet />
      </main>
    </>
  );
}
