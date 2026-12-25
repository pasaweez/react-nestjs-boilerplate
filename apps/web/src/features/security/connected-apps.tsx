import {
  useListConnectedApps,
  useRevokeConnectedApp,
} from '../../api/gen/api.ts';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { Trans, useLingui } from '@lingui/react/macro';
import { formatDate } from '../../lib/date.ts';

export function ConnectedApps() {
  const { t, i18n } = useLingui();
  const apps = useListConnectedApps();
  const revoke = useRevokeConnectedApp();

  return (
    <section className="grid gap-3">
      <h2 className="font-semibold">
        <Trans>Connected apps</Trans>
      </h2>
      <QueryState
        query={apps}
        empty={t`No apps have access to your account.`}
      />
      {!!apps.data?.length && (
        <ul className="divide-y">
          {apps.data.map(({ id, name, scopes, grantedAt }) => (
            <li key={id} className="flex items-center gap-4 py-2 text-sm">
              <span className="flex-1 break-words">
                {name}
                <span className="block text-muted-foreground">
                  {t`Scopes: ${{ scopes: scopes.join(', ') }}. Granted ${{ date: formatDate(grantedAt, i18n.locale) }}.`}
                </span>
              </span>
              <ConfirmButton
                label={t`Revoke`}
                name={name}
                message={t`Revoke access for ${name}? It can no longer get new tokens. A token it already has can work for up to 15 more minutes.`}
                onConfirm={async () => {
                  await revoke.mutateAsync({ id });
                  await apps.refetch();
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
