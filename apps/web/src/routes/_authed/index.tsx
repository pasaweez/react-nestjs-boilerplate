import { createFileRoute } from '@tanstack/react-router';
import { useGetMe } from '../../api/gen/api.ts';
import { Trans } from '@lingui/react/macro';

export const Route = createFileRoute('/_authed/')({ component: Home });

function Home() {
  const { data } = useGetMe();
  return (
    <>
      <h1 className="text-xl font-semibold">
        <Trans>Home</Trans>
      </h1>
      {data && (
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt>
            <Trans>Email</Trans>
          </dt>
          <dd>{data.email}</dd>
          <dt>
            <Trans>User id</Trans>
          </dt>
          <dd className="break-all">{data.id}</dd>
        </dl>
      )}
    </>
  );
}
