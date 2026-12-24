import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  pendingComponent: () => <p className="p-6">Loading...</p>,
  errorComponent: ({ error }) => <p role="alert" className="p-6">{error instanceof Error ? error.message : 'Unexpected error'}</p>,
});
