import {
  eventCatalog,
  MAX_WEBHOOK_ENDPOINTS,
  subscribableEventTypes,
  type EventType,
  type WebhookEndpointView,
} from '@repo/schemas';
import { useState } from 'react';
import {
  useCreateWebhookEndpoint,
  useDeleteWebhookEndpoint,
  useListWebhookEndpoints,
  useTestWebhookEndpoint,
} from '../../api/gen/api.ts';
import { Button } from '@/components/ui/button';
import { Badge } from '../../components/badge.tsx';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { SecretOnce } from '../../components/secret-once.tsx';
import { AuthForm, type Field } from '../auth/auth-form.tsx';
import { Deliveries } from './deliveries.tsx';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';

const URL_FIELD: Field = {
  name: 'url',
  label: msg`Endpoint URL (https)`,
  autoComplete: 'off',
  required: msg`Enter the URL of your endpoint`,
};

export function Webhooks() {
  const { t } = useLingui();
  const endpoints = useListWebhookEndpoints();
  const create = useCreateWebhookEndpoint();
  // Kept here: `create.data` is empty while the next request runs.
  const [created, setCreated] = useState<{ id: string; secret: string }>();
  const [shown, setShown] = useState(false);
  const count = endpoints.data?.length ?? 0;
  const max = MAX_WEBHOOK_ENDPOINTS;
  const usage = t`${count} of ${max} endpoints.`;

  return (
    <div className="grid gap-6">
      <h1 className="text-xl font-semibold">
        <Trans>Webhooks</Trans>
      </h1>
      <p className="text-sm">
        <Trans>We send signed events to your endpoints.</Trans>
        {endpoints.data && ` ${usage}`}
      </p>
      {created && shown && (
        <SecretOnce
          key={created.id}
          title={t`Signing secret`}
          value={created.secret}
          onDone={() => setShown(false)}
        />
      )}
      {count >= MAX_WEBHOOK_ENDPOINTS ? (
        <p className="text-sm">
          <Trans>
            You have the most endpoints allowed. Delete one to add another.
          </Trans>
        </p>
      ) : (
        <section className="grid gap-3">
          <h2 className="font-semibold">
            <Trans>Add endpoint</Trans>
          </h2>
          <AuthForm
            // A new form after each create.
            key={created?.id}
            fields={[URL_FIELD]}
            submit={t`Add endpoint`}
            onSubmit={async ({ url }, data) => {
              try {
                const { id, secret } = await create.mutateAsync({
                  data: {
                    url,
                    eventTypes: data.getAll('eventTypes') as string[],
                  },
                });
                setCreated({ id, secret });
                setShown(true);
                await endpoints.refetch();
              } catch (error) {
                return { field: 'url', message: (error as Error).message };
              }
            }}
          >
            <EventTypes />
          </AuthForm>
        </section>
      )}
      <QueryState query={endpoints} empty={t`No endpoints yet.`} />
      {endpoints.data?.map((endpoint) => (
        <Endpoint
          key={endpoint.id}
          endpoint={endpoint}
          onDeleted={() => endpoints.refetch()}
        />
      ))}
    </div>
  );
}

function EventTypes() {
  if (!subscribableEventTypes.length)
    return (
      <p className="text-sm">
        <Trans>
          There are no events to choose yet. The endpoint gets test deliveries.
        </Trans>
      </p>
    );
  return (
    <fieldset className="grid gap-2 text-sm">
      <legend className="font-medium">
        <Trans>Events</Trans>
      </legend>
      {subscribableEventTypes.map((type) => (
        <label key={type} className="flex gap-2">
          <input type="checkbox" name="eventTypes" value={type} />
          <span>
            {eventCatalog[type as EventType].summary}
            <code className="block">{type}</code>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function Endpoint({
  endpoint: { id, url, eventTypes, active },
  onDeleted,
}: {
  endpoint: WebhookEndpointView;
  onDeleted: () => Promise<unknown>;
}) {
  const { t } = useLingui();
  const test = useTestWebhookEndpoint();
  const remove = useDeleteWebhookEndpoint();
  const [status, setStatus] = useState('');
  // Tells the delivery list to load again.
  const [tests, setTests] = useState(0);

  async function send() {
    setStatus('');
    try {
      await test.mutateAsync({ id });
      setStatus(t`Test delivery queued.`);
      setTests((n) => n + 1);
    } catch (error) {
      setStatus((error as Error).message);
    }
  }

  return (
    <section className="grid gap-3 rounded-md border p-3">
      <h2 className="font-semibold break-all">{url}</h2>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <Badge>{active ? t`Active` : t`Disabled`}</Badge>
        {eventTypes.length ? eventTypes.join(', ') : t`Test deliveries only`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          aria-label={t`Send test to ${url}`}
          disabled={!active || test.isPending}
          onClick={() => void send()}
        >
          <Trans>Send test</Trans>
        </Button>
        <ConfirmButton
          label={t`Delete`}
          name={url}
          message={t`Delete ${url}? Its deliveries are removed too.`}
          onConfirm={async () => {
            await remove.mutateAsync({ id });
            await onDeleted();
          }}
        />
        <output className="text-sm">{status}</output>
      </div>
      <Deliveries endpointId={id} reload={tests} />
    </section>
  );
}
