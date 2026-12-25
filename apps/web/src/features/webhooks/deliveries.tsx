import { useEffect } from 'react';
import { useListWebhookDeliveries } from '../../api/gen/api.ts';
import { Badge } from '../../components/badge.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { formatDateTime } from '../../lib/date.ts';

const STATUS = {
  pending: msg`Pending`,
  delivered: msg`Delivered`,
  dead: msg`Failed`,
} as const;

export function Deliveries({
  endpointId,
  reload,
}: {
  endpointId: string;
  /** A change loads the list again. */
  reload: number;
}) {
  const { t, i18n } = useLingui();
  const deliveries = useListWebhookDeliveries(endpointId, {
    query: {
      // Poll only for a fresh delivery (a test, a first attempt). A retry can
      // wait hours; the user reloads for those.
      refetchInterval: (query) =>
        query.state.data?.some(
          (d) =>
            d.status === 'pending' &&
            Date.now() - Date.parse(d.createdAt) < 60_000,
        )
          ? 3000
          : false,
    },
  });
  const { refetch } = deliveries;
  useEffect(() => {
    if (reload) void refetch();
  }, [reload, refetch]);

  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-semibold">
        <Trans>Recent deliveries</Trans>
      </h3>
      <p className="text-sm text-muted-foreground">
        <Trans>Finished deliveries are kept for 30 days by default.</Trans>
      </p>
      <QueryState
        query={deliveries}
        empty={t`No deliveries yet. Send a test.`}
      />
      {!!deliveries.data?.length && (
        <ul className="divide-y text-sm">
          {deliveries.data.map((d) => (
            <li key={d.id} className="py-2">
              <details>
                <summary className="cursor-pointer">
                  <Badge>{t(STATUS[d.status])}</Badge>{' '}
                  {t`${{ eventType: d.eventType }}, ${{ date: formatDateTime(d.createdAt, i18n.locale) }}, attempts: ${{ attempts: d.attempts }}`}
                </summary>
                {d.attemptLog.length ? (
                  <ol className="list-decimal pl-6">
                    {d.attemptLog.map(({ at, statusCode, error, ms }) => {
                      const date = formatDateTime(at, i18n.locale);
                      const status = statusCode ?? t`no response`;
                      return (
                        <li key={at}>
                          {error
                            ? t`${date}: ${status}, ${error}, ${ms} ms`
                            : t`${date}: ${status}, ${ms} ms`}
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p>
                    <Trans>No attempt yet.</Trans>
                  </p>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
