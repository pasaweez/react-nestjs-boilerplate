import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { SecretOnce } from '../../components/secret-once.tsx';
import { authClient } from '../../lib/auth-client.ts';
import { AuthForm, type Field } from '../auth/auth-form.tsx';
import { authResult } from '../auth/result.ts';

const NAME: Field = {
  name: 'name',
  label: 'Name',
  autoComplete: 'off',
  required: 'Enter a name for the key',
};

export function ApiKeys() {
  const keys = useQuery({
    queryKey: ['api-keys'],
    queryFn: async () => (await authResult(authClient.apiKey.list())).apiKeys,
  });
  const [created, setCreated] = useState<{ id: string; key: string }>();
  const [shown, setShown] = useState(false);

  return (
    <div className="grid gap-6">
      <h1 className="text-xl font-semibold">API keys</h1>
      {created && shown && (
        <SecretOnce
          key={created.id}
          title="Your new API key"
          value={created.key}
          onDone={() => setShown(false)}
        />
      )}
      <section className="grid gap-3">
        <h2 className="font-semibold">Create API key</h2>
        <AuthForm
          // A new form after each create.
          key={created?.id}
          fields={[NAME]}
          submit="Create API key"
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
      <QueryState query={keys} empty="No API keys yet." />
      {!!keys.data?.length && (
        // Focusable, so a keyboard can scroll a narrow screen.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        <div className="overflow-x-auto" tabIndex={0}>
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Your API keys</caption>
            <thead>
              <tr>
                <th className="py-2 pr-3">Name</th>
                <th className="pr-3">Key</th>
                <th className="pr-3">Created</th>
                <th className="pr-3">Last used</th>
                <th>
                  <span className="sr-only">Actions</span>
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
                    {new Date(k.createdAt).toLocaleDateString()}
                  </td>
                  <td className="pr-3">
                    {k.lastRequest
                      ? new Date(k.lastRequest).toLocaleString()
                      : 'Never'}
                  </td>
                  <td>
                    <ConfirmButton
                      label="Revoke"
                      name={k.name ?? ''}
                      message={`Revoke ${k.name}? Apps that use this key stop working at once.`}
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
