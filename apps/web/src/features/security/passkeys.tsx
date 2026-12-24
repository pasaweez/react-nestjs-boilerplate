import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { authClient } from '../../lib/auth-client.ts';
import { authResult, errorText, UNREACHABLE } from '../auth/result.ts';

export function Passkeys() {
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
      setStatus(error ? errorText(error) : 'Passkey added.');
      if (!error) await passkeys.refetch();
    } catch {
      setStatus(UNREACHABLE);
    }
    setBusy(false);
  }

  return (
    <section className="grid justify-items-start gap-3">
      <h2 className="font-semibold">Passkeys</h2>
      <QueryState query={passkeys} empty="You have no passkeys." />
      {!!passkeys.data?.length && (
        <ul className="w-full divide-y">
          {passkeys.data.map(({ id, name, createdAt }) => (
            <li key={id} className="flex items-center gap-4 py-2 text-sm">
              <span className="flex-1 break-words">
                {name || 'Passkey'}
                <span className="block text-muted-foreground">
                  Added {new Date(createdAt).toLocaleDateString()}
                </span>
              </span>
              <ConfirmButton
                label="Remove"
                name={`${name || 'Passkey'}, added ${new Date(createdAt).toLocaleDateString()}`}
                message={`Remove ${name || 'this passkey'}? You can no longer sign in with it.`}
                onConfirm={async () => {
                  await authResult(authClient.passkey.deletePasskey({ id }));
                  setStatus('Passkey removed.');
                  await passkeys.refetch();
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <Button disabled={busy} onClick={() => void add()}>
        Add a passkey
      </Button>
      <output className="text-sm">{status}</output>
    </section>
  );
}
