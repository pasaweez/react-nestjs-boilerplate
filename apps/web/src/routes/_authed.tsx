import { createFileRoute } from '@tanstack/react-router';
import { Layout } from '../features/layout/layout.tsx';
import { requireSession } from '../features/layout/require-session.ts';

export const Route = createFileRoute('/_authed')({
  beforeLoad: ({ context, location }) =>
    requireSession(context.queryClient, location),
  component: Layout,
});
