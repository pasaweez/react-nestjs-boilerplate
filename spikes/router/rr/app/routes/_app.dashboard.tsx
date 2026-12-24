import { getGetCurrentWeatherQueryOptions, getGetPm25QueryOptions } from '@/shared/api/gen';
import { DashboardPage } from '@/shared/pages/Dashboard';
import { queryClient } from '@/lib/query-client';

export const clientLoader = async () => {
  await Promise.all([
    queryClient.ensureQueryData(getGetCurrentWeatherQueryOptions()),
    queryClient.ensureQueryData(getGetPm25QueryOptions()),
  ]);
  return null;
};

export default DashboardPage;
