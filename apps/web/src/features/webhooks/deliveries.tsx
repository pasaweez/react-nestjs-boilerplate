import { useEffect } from 'react';
import { useListWebhookDeliveries } from '../../api/gen/api.ts';
import { Badge } from '../../components/badge.tsx';
import { QueryState } from '../../components/query-state.tsx';

const STATUS = {
  pending: 'Pending',
  delivered: 'Delivered',
  dead: 'Failed',
} as const;

export function Deliveries({
  endpointId,
  reload,
}: {
  endpointId: string;
  /** A change loads the list again. */
  reload: number;
}) {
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
      <h3 className="text-sm font-semibold">Recent deliveries</h3>
      <p className="text-sm text-muted-foreground">
        Finished deliveries are kept for 30 days by default.
      </p>
      <QueryState query={deliveries} empty="No deliveries yet. Send a test." />
      {!!deliveries.data?.length && (
        <ul className="divide-y text-sm">
          {deliveries.data.map((d) => (
            <li key={d.id} className="py-2">
              <details>
                <summary className="cursor-pointer">
                  <Badge>{STATUS[d.status]}</Badge> {d.eventType},{' '}
                  {new Date(d.createdAt).toLocaleString()}, attempts:{' '}
                  {d.attempts}
                </summary>
                {d.attemptLog.length ? (
                  <ol className="list-decimal pl-6">
                    {d.attemptLog.map((a) => (
                      <li key={a.at}>
                        {new Date(a.at).toLocaleString()}:{' '}
                        {a.statusCode ?? 'no response'}
                        {a.error && `, ${a.error}`}, {a.ms} ms
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>No attempt yet.</p>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
