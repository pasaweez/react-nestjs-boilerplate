import { createFileRoute } from '@tanstack/react-router';
import { getGetStationQueryOptions } from '@/shared/api/gen';
import { StationPage } from '@/shared/pages/Station';

export const Route = createFileRoute('/_app/stations/$stationId')({
  loader: async ({ context: { queryClient }, params }) => {
    await queryClient.ensureQueryData(getGetStationQueryOptions(params.stationId));
  },
  component: Station,
  errorComponent: ({ error }) => <p role="alert" className="p-6">Station error: {error instanceof Error ? error.message : 'unknown'}</p>,
});

function Station() {
  const { stationId } = Route.useParams();
  return <StationPage stationId={stationId} />;
}
