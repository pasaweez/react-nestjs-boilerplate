import { Trans } from '@lingui/react/macro';

/** What a list shows while it has no rows to show. */
export function QueryState({
  query,
  empty,
}: {
  query: { isPending: boolean; error: unknown; data?: unknown };
  empty: string;
}) {
  if (query.error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {(query.error as Error).message}
      </p>
    );
  if (query.isPending)
    return (
      <p className="text-sm">
        <Trans>Loading...</Trans>
      </p>
    );
  if (Array.isArray(query.data) && !query.data.length)
    return <p className="text-sm">{empty}</p>;
  return null;
}
