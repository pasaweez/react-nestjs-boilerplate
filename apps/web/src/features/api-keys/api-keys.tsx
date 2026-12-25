import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { SecretOnce } from '../../components/secret-once.tsx';
import { authClient } from '../../lib/auth-client.ts';
import { AuthForm, type Field } from '../auth/auth-form.tsx';
import { authResult } from '../auth/result.ts';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { formatDate, formatDateTime } from '../../lib/date.ts';

const NAME: Field = {
  name: 'name',
  label: msg`Name`,
  autoComplete: 'off',
  required: msg`Enter a name for the key`,
};

export function ApiKeys() {
  const { t, i18n } = useLingui();
  const keys = useQuery({
    queryKey: ['api-keys'],
    queryFn: async () => (await authResult(authClient.apiKey.list())).apiKeys,
  });
  const [created, setCreated] = useState<{ id: string; key: string }>();
  const [shown, setShown] = useState(false);

  return (
    <div className="grid gap-6">
      <h1 className="text-xl font-semibold">
        <Trans>API keys</Trans>
      </h1>
      {created && shown && (
        <SecretOnce
          key={created.id}
          title={t`Your new API key`}
          value={created.key}
          onDone={() => setShown(false)}
        />
      )}
      <section className="grid gap-3">
        <h2 className="font-semibold">
          <Trans>Create API key</Trans>
        </h2>
        <AuthForm
          // A new form after each create.
          key={created?.id}
          fields={[NAME]}
          submit={t`Create API key`}
          onSubmit={async ({ name }) => {
            try {
              const data = await authResult(authClient.apiKey.create({ name }));
              setCreated({ id: data.id, key: data.key });
              setShown(true);
              await keys.refetch();
            } catch (error) {
              return { field: 'name', message: (error as Error).message };
            }
          }}
        />
      </section>
      <QueryState query={keys} empty={t`No API keys yet.`} />
      {!!keys.data?.length && (
        // Focusable, so a keyboard can scroll a narrow screen.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        <div className="overflow-x-auto" tabIndex={0}>
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              <Trans>Your API keys</Trans>
            </caption>
            <thead>
              <tr>
                <th className="py-2 pr-3">
                  <Trans>Name</Trans>
                </th>
                <th className="pr-3">
                  <Trans>Key</Trans>
                </th>
                <th className="pr-3">
                  <Trans>Created</Trans>
                </th>
                <th className="pr-3">
                  <Trans>Last used</Trans>
                </th>
                <th>
                  <span className="sr-only">{t`Actions`}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {keys.data.map((k) => (
                <tr key={k.id}>
                  <td className="py-2 pr-3 break-all">{k.name}</td>
                  <td className="pr-3">
                    <code>{k.start}...</code>
                  </td>
                  <td className="pr-3">
                    {formatDate(k.createdAt, i18n.locale)}
                  </td>
                  <td className="pr-3">
                    {k.lastRequest
                      ? formatDateTime(k.lastRequest, i18n.locale)
                      : t`Never`}
                  </td>
                  <td>
                    <ConfirmButton
                      label={t`Revoke`}
                      name={k.name ?? ''}
                      message={t`Revoke ${{ name: k.name }}? Apps that use this key stop working at once.`}
                      onConfirm={async () => {
                        await authResult(
                          authClient.apiKey.delete({ keyId: k.id }),
                        );
                        if (created?.id === k.id) setShown(false);
                        await keys.refetch();
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
