import { getGetStationQueryOptions } from '@/shared/api/gen';
import { StationPage } from '@/shared/pages/Station';
import { queryClient } from '@/lib/query-client';
import type { Route } from './+types/_app.stations.$stationId';

export const clientLoader = async ({ params }: Route.ClientLoaderArgs) => {
  await queryClient.ensureQueryData(getGetStationQueryOptions(params.stationId));
  return null;
};

export default function Station({ params }: Route.ComponentProps) {
  return <StationPage stationId={params.stationId} />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <p role="alert" className="p-6">Station error: {error instanceof Error ? error.message : 'unknown'}</p>;
}
