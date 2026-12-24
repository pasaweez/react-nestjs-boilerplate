import { createFileRoute } from '@tanstack/react-router';
import { getGetCurrentWeatherQueryOptions, getGetPm25QueryOptions } from '@/shared/api/gen';
import { DashboardPage } from '@/shared/pages/Dashboard';

export const Route = createFileRoute('/_app/dashboard')({
  loader: async ({ context: { queryClient } }) => {
    await Promise.all([
      queryClient.ensureQueryData(getGetCurrentWeatherQueryOptions()),
      queryClient.ensureQueryData(getGetPm25QueryOptions()),
    ]);
  },
  component: DashboardPage,
});
