import { createFileRoute } from '@tanstack/react-router';
import { Consent } from '../features/consent/consent.tsx';
import { requireSession } from '../features/layout/require-session.ts';

export const Route = createFileRoute('/consent')({
  beforeLoad: async ({ context, location }) => ({
    me: await requireSession(context.queryClient, location),
  }),
  component: ConsentPage,
});

function ConsentPage() {
  const { me } = Route.useRouteContext();
  return <Consent email={me.email} />;
}
