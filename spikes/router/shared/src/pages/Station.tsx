import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useGetStation } from '../api/gen';

export function StationPage({ stationId }: { stationId: string }) {
  const r = useGetStation(stationId).data;
  const s = r?.status === 200 ? r.data : undefined;
  return (
    <Card className="m-6 max-w-md">
      <CardHeader><CardTitle>{s?.name}</CardTitle></CardHeader>
      <CardContent data-testid="station">{s ? `${s.district}: ${s.tempC} C, PM2.5 ${s.pm25}` : '...'}</CardContent>
    </Card>
  );
}
