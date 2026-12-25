import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from '../../lib/auth-client.ts';
import { ErrorSummary } from '../auth/auth-form.tsx';
import { AuthPage } from '../auth/auth-page.tsx';
import { errorText, unreachable } from '../auth/result.ts';
import { redirectHost, scopeText } from './describe.ts';
import { Trans, useLingui } from '@lingui/react/macro';

/**
 * MCP OAuth consent. The values come from the page query; the server checks its signature on
 * Allow and Deny.
 */
export function Consent({ email }: { email: string }) {
  const { t } = useLingui();
  const query = new URLSearchParams(window.location.search);
  const clientId = query.get('client_id') ?? '';
  const scopes = (query.get('scope') ?? '').split(' ').filter(Boolean);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const client = useQuery({
    queryKey: ['oauth-client', clientId],
    queryFn: async () => {
      const { data, error } = await authClient.$fetch<{
        client_name?: string;
      }>('/oauth2/public-client', { query: { client_id: clientId } });
      if (error) throw new Error(errorText(error));
      return data;
    },
  });

  async function answer(accept: boolean) {
    setBusy(true);
    setError(undefined);
    try {
      // On success the auth client leaves for the client's redirect URI.
      const { error } = await authClient.$fetch('/oauth2/consent', {
        method: 'POST',
        body: { accept },
      });
      if (!error) return;
      setError(errorText(error));
    } catch {
      setError(unreachable());
    }
    setBusy(false);
  }

  if (client.isPending) return <AuthPage title={t`Loading`}>{null}</AuthPage>;
  if (client.isError)
    return (
      <AuthPage title={t`Cannot show this request`}>
        <ErrorSummary errors={[{ message: client.error.message }]} />
      </AuthPage>
    );
  const app = client.data.client_name || t`An unnamed app`;
  const host = redirectHost(query.get('redirect_uri') ?? '');
  // `t`, not <Trans>, for a text with data: <Trans> reads `<b>` in a value as markup.
  return (
    <AuthPage title={t`${app} wants to access your account`}>
      <p className="text-sm">{t`Signed in as ${email}`}</p>
      <ErrorSummary errors={error ? [{ message: error }] : []} />
      <p className="text-sm font-medium">
        <Trans>This app will be able to:</Trans>
      </p>
      <ul className="list-disc pl-5 text-sm">
        {/* No scope limits the tools, so every app gets them. */}
        <li>
          <Trans>
            Use the MCP tools as you. They may read and change your data.
          </Trans>
        </li>
        {scopes.map((scope) => (
          <li key={scope}>{scopeText(scope)}</li>
        ))}
      </ul>
      <p className="text-sm">{t`You will be sent to ${host}.`}</p>
      <p className="text-sm text-muted-foreground">
        <Trans>You can revoke access in Settings &gt; Security.</Trans>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void answer(false)}
        >
          <Trans>Deny</Trans>
        </Button>
        <Button disabled={busy} onClick={() => void answer(true)}>
          <Trans>Allow</Trans>
        </Button>
      </div>
    </AuthPage>
  );
}
