import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { authClient } from '../../lib/auth-client.ts';
import { authResult, errorText, unreachable } from '../auth/result.ts';
import { Trans, useLingui } from '@lingui/react/macro';
import { formatDate } from '../../lib/date.ts';

export function Passkeys() {
  const { t, i18n } = useLingui();
  const passkeys = useQuery({
    queryKey: ['passkeys'],
    queryFn: () => authResult(authClient.passkey.listUserPasskeys()),
  });
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function add() {
    setBusy(true);
    setStatus('');
    try {
      const { error } = await authClient.passkey.addPasskey();
      setStatus(error ? errorText(error) : t`Passkey added.`);
      if (!error) await passkeys.refetch();
    } catch {
      setStatus(unreachable());
    }
    setBusy(false);
  }

  return (
    <section className="grid justify-items-start gap-3">
      <h2 className="font-semibold">
        <Trans>Passkeys</Trans>
      </h2>
      <QueryState query={passkeys} empty={t`You have no passkeys.`} />
      {!!passkeys.data?.length && (
        <ul className="w-full divide-y">
          {passkeys.data.map(({ id, name, createdAt }) => {
            const shownName = name || t`Passkey`;
            const date = formatDate(createdAt, i18n.locale);
            return (
              <li key={id} className="flex items-center gap-4 py-2 text-sm">
                <span className="flex-1 break-words">
                  {shownName}
                  <span className="block text-muted-foreground">
                    {t`Added ${date}`}
                  </span>
                </span>
                <ConfirmButton
                  label={t`Remove`}
                  name={t`${shownName}, added ${date}`}
                  message={
                    name
                      ? t`Remove ${name}? You can no longer sign in with it.`
                      : t`Remove this passkey? You can no longer sign in with it.`
                  }
                  onConfirm={async () => {
                    await authResult(authClient.passkey.deletePasskey({ id }));
                    setStatus(t`Passkey removed.`);
                    await passkeys.refetch();
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
      <Button disabled={busy} onClick={() => void add()}>
        <Trans>Add a passkey</Trans>
      </Button>
      <output className="text-sm">{status}</output>
    </section>
  );
}
